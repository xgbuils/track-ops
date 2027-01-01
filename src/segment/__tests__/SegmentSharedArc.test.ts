import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { GreatCircleArc } from "../../spheric-geometry/GreatCircleArc.ts";
import { ToleranceCorridorFactory } from "../../spheric-geometry/ToleranceCorridorFactory.ts";
import type { Segment, SegmentConfig } from "../Segment.ts";
import { SegmentFactory } from "../SegmentFactory.ts";
import { SegmentSharedArc } from "../SegmentSharedArc.ts";

type Point = { longitude: number; latitude: number };

describe("SegmentSharedArc", () => {
  const RADIUS = 6_371_000;
  const TOLERANCE = 1;
  const ANGLE_TOLERANCE = 18;
  const coordinateFactory = new CoordinateFactory(
    RADIUS,
    TOLERANCE,
  );
  const segmentFactory = new SegmentFactory(
    RADIUS,
    TOLERANCE,
    ANGLE_TOLERANCE,
  );
  const config: SegmentConfig = {
    angleTolerance: ANGLE_TOLERANCE,
    coordinateFactory,
    toleranceCorridorFactory: new ToleranceCorridorFactory(
      RADIUS,
      TOLERANCE,
    ),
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

  function overlap(
    first: Segment,
    second: Segment,
  ): Array<Point> | null {
    const [firstStart, firstEnd] = first.toPrimitive();
    const [secondStart, secondEnd] = second.toPrimitive();
    const resolver = new SegmentSharedArc(
      first,
      second,
      GreatCircleArc.fromPositions(firstStart, firstEnd),
      GreatCircleArc.fromPositions(secondStart, secondEnd),
      config,
    );
    const points = resolver.resolve();
    return points === null
      ? null
      : points.map((coordinate) => coordinate.toPrimitive());
  }

  it("returns the collinear overlap of partially overlapping segments", () => {
    const result = overlap(
      createSegment(0, 0, 4, 0),
      createSegment(2, 0, 6, 0),
    );

    expect(result).not.toBeNull();
    expect(result![0].longitude).toBeCloseTo(2, 12);
    expect(result![0].latitude).toBeCloseTo(0, 12);
    expect(result![1].longitude).toBeCloseTo(4, 12);
    expect(result![1].latitude).toBeCloseTo(0, 12);
  });

  it("returns the tolerance-limited overlap for a shallow crossing", () => {
    const slope = Math.tan(Math.PI / 18);
    const result = overlap(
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
