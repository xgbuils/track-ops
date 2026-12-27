import { describe, expect, it } from "vitest";
import { AreaFactory } from "../AreaFactory.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";

describe("AreaFactory", () => {
  const coordFactory = new CoordinateFactory(6371000, 1);
  const areaFactory = new AreaFactory(6371000, 1, coordFactory);

  it("creates an Area bounded by the min and max latitudes and longitudes", () => {
    const c1 = coordFactory.create(2.3, 41.5);
    const c2 = coordFactory.create(2.1, 41.3);
    const area = areaFactory.create(c1, c2);

    expect(area.includes(c1)).toBe(true);
    expect(area.includes(c2)).toBe(true);
    expect(area.isVertex(coordFactory.create(2.3, 41.3))).toBe(true);
    expect(area.isVertex(coordFactory.create(2.1, 41.5))).toBe(true);
  });

  it("normalizes inverted coordinate pairs regardless of order", () => {
    const northWest = coordFactory.create(1.5, 41.5);
    const southEast = coordFactory.create(2.5, 41.2);
    const area = areaFactory.create(northWest, southEast);

    expect(area.isBorder(coordFactory.create(2.0, 41.2))).toBe(true); // south edge
    expect(area.isBorder(coordFactory.create(2.0, 41.5))).toBe(true); // north edge
    expect(area.includes(coordFactory.create(2.6, 41.3))).toBe(false);
  });
});
