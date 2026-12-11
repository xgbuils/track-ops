import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import type { Segment } from "../Segment.ts";
import { SegmentFactory } from "../SegmentFactory.ts";

describe("Segment.isDegenerated", () => {
  const radius = 6_371_000;
  const tolerance = 1;
  const coordinateFactory = new CoordinateFactory(radius, tolerance, 18);
  const segmentFactory = new SegmentFactory(radius, tolerance, 18);

  function createSegment(endDistanceMeters: number): Segment {
    const endLongitude = endDistanceMeters / radius * 180 / Math.PI;
    return segmentFactory.create(
      coordinateFactory.create(0, 0),
      coordinateFactory.create(endLongitude, 0),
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

describe("Segment endpoint orientation", () => {
  const coordinateFactory = new CoordinateFactory(6_371_000, 1, 18);
  const segmentFactory = new SegmentFactory(6_371_000, 1, 18);

  it.each([
    {
      name: "reversed longitude order",
      start: [3, 0],
      end: [1, 0],
      expected: [[1, 0], [3, 0]],
    },
    {
      name: "reversed latitude order at the same longitude",
      start: [0, 2],
      end: [0, 1],
      expected: [[0, 1], [0, 2]],
    },
    {
      name: "short arc across the antimeridian",
      start: [-179, 0],
      end: [179, 0],
      expected: [[179, 0], [-179, 0]],
    },
    {
      name: "180-degree longitude delta",
      start: [90, 5],
      end: [-90, -5],
      expected: [[-90, -5], [90, 5]],
    },
    {
      name: "equivalent antimeridian longitudes",
      start: [180, 10],
      end: [-180, 10],
      expected: [[180, 10], [-180, 10]],
    },
  ])("orders endpoints canonically for $name", ({ start, end, expected }) => {
    const segment = segmentFactory.create(
      coordinateFactory.create(start[0], start[1]),
      coordinateFactory.create(end[0], end[1]),
    );

    expect(segment.toPrimitive()).toEqual(expected.map(([longitude, latitude]) => ({
      longitude,
      latitude,
    })));
  });
});
