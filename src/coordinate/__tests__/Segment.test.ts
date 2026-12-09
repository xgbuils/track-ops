import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../CoordinateFactory.ts";
import { Segment } from "../Segment.ts";

describe("Segment.isDegenerated", () => {
  const radius = 6_371_000;
  const tolerance = 1;
  const coordinateFactory = new CoordinateFactory(radius, tolerance, 18);

  function createSegment(endDistanceMeters: number): Segment {
    const endLongitude = endDistanceMeters / radius * 180 / Math.PI;
    return new Segment(
      coordinateFactory.create(0, 0),
      coordinateFactory.create(endLongitude, 0),
      coordinateFactory,
    );
  }

  it("considers segments shorter than the coordinate tolerance degenerated", () => {
    expect(createSegment(tolerance / 2).isDegenerated()).toBe(true);
  });

  it("does not consider segments at or above the coordinate tolerance degenerated", () => {
    expect(createSegment(tolerance).isDegenerated()).toBe(false);
    expect(createSegment(tolerance * 2).isDegenerated()).toBe(false);
  });
});
