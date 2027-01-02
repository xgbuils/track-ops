import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { BoundaryCut } from "../../monotonic-path/BoundaryCut.ts";
import { PathCut } from "../PathCut.ts";

const coordinateFactory = new CoordinateFactory(6_371_000, 1);

describe("PathCut", () => {
  const coord = coordinateFactory.create(1, 0);

  it("orders by subpath before comparing boundary cuts", () => {
    const first = new PathCut(0, BoundaryCut.at(coord, 5));
    const second = new PathCut(1, BoundaryCut.at(coord, 0));

    expect(first.compareTo(second)).toBeLessThan(0);
  });

  it("orders by boundary cut within the same subpath", () => {
    const first = new PathCut(0, BoundaryCut.at(coord, 1));
    const second = new PathCut(0, BoundaryCut.at(coord, 2));

    expect(first.compareTo(second)).toBeLessThan(0);
  });

  it("considers equal subpath and coordinate as equal", () => {
    const first = new PathCut(0, BoundaryCut.at(coord, 1));
    const second = new PathCut(0, BoundaryCut.at(coord, 1.5));

    expect(first.isEqual(second)).toBe(true);
  });
});
