import { describe, expect, it } from "vitest";
import { SegmentClipper } from "../SegmentClipper.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";

describe("SegmentClipper", () => {
  const EARTH_RADIUS_METERS = 6_371_000;
  const TOLERANCE_METERS = 1_000;
  const factory = new CoordinateFactory(EARTH_RADIUS_METERS, TOLERANCE_METERS);

  const NORTH = 41.5;
  const SOUTH = 41.3;
  const EAST = 2.3;
  const WEST = 2.1;

  const makeClipper = () => new SegmentClipper({
    north: NORTH,
    south: SOUTH,
    east: EAST,
    west: WEST,
  });

  it("returns the original endpoints for a segment fully inside the area", () => {
    const start = factory.create(2.15, 41.35);
    const end = factory.create(2.25, 41.45);

    const clipped = makeClipper().resolve(start, end);

    expect(clipped).not.toBeNull();
    expect(clipped!.start).toBe(start);
    expect(clipped!.end).toBe(end);
  });

  it("clips a segment that crosses the west boundary", () => {
    const start = factory.create(2.0, 41.4);
    const end = factory.create(2.2, 41.4);

    const clipped = makeClipper().resolve(start, end);

    expect(clipped).not.toBeNull();
    expect(clipped!.start.toPrimitive()).toEqual({
      longitude: WEST,
      latitude: 41.4,
    });
    expect(clipped!.end).toBe(end);
  });

  it("returns null for a segment that lies entirely outside the area", () => {
    const start = factory.create(2.2, 41.8);
    const end = factory.create(2.25, 41.9);

    expect(makeClipper().resolve(start, end)).toBeNull();
  });
});
