import { describe, expect, it } from "vitest";
import { AreaBuilder } from "../AreaBuilder.ts";
import { AreaFactory } from "../AreaFactory.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";

describe("AreaBuilder", () => {
  const coordFactory = new CoordinateFactory(6371000, 1000);
  const areaFactory = new AreaFactory(6371000, 1000, coordFactory);

  it("builds a single-point area when no extra coordinates are added", () => {
    const initial = coordFactory.create(2.2, 41.4);
    const area = new AreaBuilder(initial, areaFactory).build();

    expect(area.includes(initial)).toBe(true);
    expect(area.isVertex(initial)).toBe(true);
    expect(area.includes(coordFactory.create(2.2, 41.405))).toBe(true);
    expect(area.includes(coordFactory.create(2.2, 41.45))).toBe(false);
  });

  it("expands bounds as coordinates are added with add", () => {
    const builder = new AreaBuilder(coordFactory.create(2.2, 41.4), areaFactory);

    const area = builder
      .add(coordFactory.create(2.1, 41.3))
      .add(coordFactory.create(2.3, 41.5))
      .build();

    expect(area.includes(coordFactory.create(2.2, 41.4))).toBe(true);
    expect(area.isVertex(coordFactory.create(2.3, 41.5))).toBe(true);
    expect(area.includes(coordFactory.create(2.301, 41.4))).toBe(true);
    expect(area.includes(coordFactory.create(2.5, 41.5))).toBe(false);
  });

  it("handles negative coordinates and preserves bounds regardless of insertion order", () => {
    const a = coordFactory.create(-3.8, 40.3);
    const b = coordFactory.create(-3.6, 40.5);

    const area1 = new AreaBuilder(a, areaFactory).add(b).build();
    const area2 = new AreaBuilder(b, areaFactory).add(a).build();

    expect(area1.contains(area2)).toBe(true);
    expect(area2.contains(area1)).toBe(true);
  });
});
