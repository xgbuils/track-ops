import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ToleranceCorridorFactory } from "../../spheric-geometry/ToleranceCorridorFactory.ts";
import type { Segment } from "../Segment.ts";
import { SegmentFactory } from "../SegmentFactory.ts";
import { SegmentIntersection } from "../SegmentIntersection.ts";

type Point = { longitude: number; latitude: number };

describe("SegmentIntersection", () => {
  const RADIUS = 6_371_000;
  const TOLERANCE = 1;
  const ANGLE_TOLERANCE = 18;
  const coordinateFactory = new CoordinateFactory(
    RADIUS,
    TOLERANCE,
    ANGLE_TOLERANCE,
  );
  const segmentFactory = new SegmentFactory(
    RADIUS,
    TOLERANCE,
    ANGLE_TOLERANCE,
  );
  const toleranceCorridorFactory = new ToleranceCorridorFactory(
    RADIUS,
    TOLERANCE,
  );
  const config = {
    angleTolerance: ANGLE_TOLERANCE,
    coordinateFactory,
    toleranceCorridorFactory,
  };

  function createSegment(
    startLongitude: number,
    startLatitude: number,
    endLongitude: number,
    endLatitude: number,
  ): Segment {
    return segmentFactory.create(
      coordinateFactory.create(startLongitude, startLatitude),
      coordinateFactory.create(endLongitude, endLatitude),
    );
  }

  function resolve(first: Segment, second: Segment): Array<Point> | null {
    const points = new SegmentIntersection(first, second, config).resolve();
    return points === null
      ? null
      : points.map((coordinate) => coordinate.toPrimitive());
  }

  it("returns the collinear overlap for partially overlapping segments", () => {
    const result = resolve(
      createSegment(0, 0, 4, 0),
      createSegment(2, 0, 6, 0),
    );

    expect(result).not.toBeNull();
    expect(result![0].longitude).toBeCloseTo(2, 12);
    expect(result![0].latitude).toBeCloseTo(0, 12);
    expect(result![1].longitude).toBeCloseTo(4, 12);
    expect(result![1].latitude).toBeCloseTo(0, 12);
  });

  it("returns the exact crossing point when the angle exceeds the tolerance", () => {
    const result = resolve(
      createSegment(-1, 0, 1, 0),
      createSegment(0, -1, 0, 1),
    );

    expect(result).not.toBeNull();
    expect(result![0]).toEqual(result![1]);
    expect(result![0]).toEqual({ longitude: 0, latitude: 0 });
  });

  it("projects a degenerate segment onto the other segment", () => {
    const result = resolve(
      createSegment(0.5, 0, 0.5, 0),
      createSegment(0, 0, 1, 0),
    );

    expect(result).not.toBeNull();
    expect(result![0]).toEqual(result![1]);
    expect(result![0].longitude).toBeCloseTo(0.5, 12);
    expect(result![0].latitude).toBeCloseTo(0, 12);
  });

  it("returns null when the crossing lies outside either finite arc", () => {
    const result = resolve(
      createSegment(-1, 0, 0, 0),
      createSegment(0.000005, 0, 0.000005, 1),
    );

    expect(result).toBeNull();
  });

  it("returns a tolerance-limited overlap for a shallow crossing", () => {
    const slope = Math.tan(Math.PI / 18);
    const result = resolve(
      createSegment(-1, 0, 1, 0),
      createSegment(-1, -slope, 1, slope),
    );

    expect(result).not.toBeNull();
    expect(result![0]).not.toEqual(result![1]);

    const length = coordinateFactory
      .create(result![0].longitude, result![0].latitude)
      .distance(
        coordinateFactory.create(result![1].longitude, result![1].latitude),
      );
    expect(length).toBeGreaterThan(0);
    expect(length).toBeLessThan(12);
  });
});
