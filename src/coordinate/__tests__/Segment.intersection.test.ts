import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../CoordinateFactory.ts";
import type { Segment } from "../Segment.ts";
import { SegmentFactory } from "../SegmentFactory.ts";

describe("Segment.intersection", () => {
  const RADIUS = 6_371_000;
  const TOLERANCE = 1;
  const ANGLE_TOLERANCE = 18;
  const factory = new CoordinateFactory(RADIUS, TOLERANCE, ANGLE_TOLERANCE);
  const segmentFactory = new SegmentFactory(
    RADIUS,
    TOLERANCE,
    ANGLE_TOLERANCE,
  );

  function createSegment(
    startLongitude: number,
    startLatitude: number,
    endLongitude: number,
    endLatitude: number,
  ): Segment {
    return segmentFactory.create(
      factory.create(startLongitude, startLatitude),
      factory.create(endLongitude, endLatitude),
    );
  }

  function segmentPoint(
    segment: Segment | null | undefined,
    index: 0 | 1,
  ): { longitude: number; latitude: number } | undefined {
    return segment?.toPrimitive()[index];
  }

  function expectSegmentPoint(
    segment: Segment | null,
    index: 0 | 1,
    longitude: number,
    latitude: number,
  ): void {
    expect(segmentPoint(segment, index)?.longitude).toBeCloseTo(longitude, 12);
    expect(segmentPoint(segment, index)?.latitude).toBeCloseTo(latitude, 12);
  }

  function segmentLength(segment: Segment): number {
    const [start, end] = segment.toPrimitive();
    return factory.create(start.longitude, start.latitude).distance(
      factory.create(end.longitude, end.latitude),
    );
  }

  function greatCircleAngle(first: Segment, second: Segment): number {
    const vector = (segment: Segment, end: "start" | "end") => {
      const { longitude, latitude } = segment.toPrimitive()[end === "start" ? 0 : 1];
      const longitudeRadians = longitude * Math.PI / 180;
      const latitudeRadians = latitude * Math.PI / 180;
      return {
        x: Math.cos(latitudeRadians) * Math.cos(longitudeRadians),
        y: Math.cos(latitudeRadians) * Math.sin(longitudeRadians),
        z: Math.sin(latitudeRadians),
      };
    };
    const cross = (a: ReturnType<typeof vector>, b: ReturnType<typeof vector>) => ({
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    });
    const dot = (a: ReturnType<typeof vector>, b: ReturnType<typeof vector>) =>
      a.x * b.x + a.y * b.y + a.z * b.z;
    const magnitude = (value: ReturnType<typeof cross>) => Math.sqrt(dot(value, value));
    const firstNormal = cross(vector(first, "start"), vector(first, "end"));
    const secondNormal = cross(vector(second, "start"), vector(second, "end"));
    return Math.acos(
      Math.abs(dot(firstNormal, secondNormal))
        / (magnitude(firstNormal) * magnitude(secondNormal)),
    ) * 180 / Math.PI;
  }

  it("uses the midpoint when two endpoints are within tolerance", () => {
    const first = segmentFactory.create(
      factory.create(-1, 0),
      factory.create(0, 0),
    );
    const second = segmentFactory.create(
      factory.create(0.000005, 0),
      factory.create(1, 0),
    );

    const overlap = first.intersection(second);

    expect(overlap).not.toBeNull();
    expect(segmentPoint(overlap, 0)).toEqual(segmentPoint(overlap, 1));
    expect(segmentPoint(overlap, 0)?.longitude).toBeCloseTo(0.0000025, 9);
    expect(segmentPoint(overlap, 0)?.latitude).toBe(0);
  });

  it("does not report a crossing outside either finite arc", () => {
    const first = createSegment(-1, 0, 0, 0);
    const second = createSegment(0.000005, 0, 0.000005, 1);

    const overlap = first.intersection(second);

    expect(overlap).toBeNull();
  });

  it("only treats endpoint gaps strictly below the distance tolerance as contact", () => {
    const longitudeForOneMeter = 180 / (Math.PI * 6_371_000);
    const first = createSegment(-1, 0, 0, 0);

    const belowTolerance = createSegment(
      longitudeForOneMeter / 2,
      0,
      1,
      0,
    );
    const atTolerance = createSegment(longitudeForOneMeter, 0, 1, 0);
    const aboveTolerance = createSegment(longitudeForOneMeter * 1.5, 0, 1, 0);

    const contact = first.intersection(belowTolerance);

    expect(contact).not.toBeNull();
    expect(segmentPoint(contact, 0)).toEqual(segmentPoint(contact, 1));
    expect(segmentPoint(contact, 0)?.longitude).toBeCloseTo(
      longitudeForOneMeter / 4,
      12,
    );
    expect(first.intersection(atTolerance)).toBeNull();
    expect(first.intersection(aboveTolerance)).toBeNull();
  });

  it("returns the middle segment for nearby parallel segments", () => {
    const first = segmentFactory.create(
      factory.create(-0.01, 0),
      factory.create(0.01, 0),
    );
    const second = segmentFactory.create(
      factory.create(-0.01, 0.000005),
      factory.create(0.01, 0.000005),
    );

    const overlap = first.intersection(second);

    expect(overlap).not.toBeNull();
    expect(segmentLength(overlap!)).toBeGreaterThan(2_000);
  });

  it("returns null for parallel segments separated by more than tolerance", () => {
    const first = createSegment(-0.01, 0, 0.01, 0);
    const second = createSegment(-0.01, 0.00002, 0.01, 0.00002);

    expect(first.intersection(second)).toBeNull();
  });

  it("returns the exact collinear overlap for partial, contained, and reversed segments", () => {
    const first = createSegment(0, 0, 4, 0);
    const partial = createSegment(2, 0, 6, 0);
    const contained = createSegment(1, 0, 3, 0);
    const reversed = createSegment(3, 0, 1, 0);

    const partialOverlap = first.intersection(partial);
    const containedOverlap = first.intersection(contained);
    const reversedOverlap = first.intersection(reversed);
    const identicalOverlap = first.intersection(first);

    expectSegmentPoint(partialOverlap, 0, 2, 0);
    expectSegmentPoint(partialOverlap, 1, 4, 0);
    expectSegmentPoint(containedOverlap, 0, 1, 0);
    expectSegmentPoint(containedOverlap, 1, 3, 0);
    expectSegmentPoint(reversedOverlap, 0, 1, 0);
    expectSegmentPoint(reversedOverlap, 1, 3, 0);
    expectSegmentPoint(identicalOverlap, 0, 0, 0);
    expectSegmentPoint(identicalOverlap, 1, 4, 0);
  });

  it("keeps an exact crossing point when the angle exceeds the tolerance", () => {
    const horizontal = segmentFactory.create(
      factory.create(-1, 0),
      factory.create(1, 0),
    );
    const vertical = segmentFactory.create(
      factory.create(0, -1),
      factory.create(0, 1),
    );

    const overlap = horizontal.intersection(vertical);

    expect(overlap).not.toBeNull();
    expect(segmentPoint(overlap, 0)).toEqual(segmentPoint(overlap, 1));
    expect(segmentPoint(overlap, 0)).toEqual({ longitude: 0, latitude: 0 });
  });

  it("calculates intersections where the great-circle arcs cross", () => {
    const eastWestArc = createSegment(-45, 30, 45, 30);
    const meridianArc = createSegment(0, 0, 0, 70);

    const intersection = eastWestArc.intersection(meridianArc);

    expect(segmentPoint(intersection, 0)?.longitude).toBeCloseTo(0, 12);
    expect(segmentPoint(intersection, 0)?.latitude).toBeCloseTo(39.2315204836, 9);
    expect(segmentPoint(intersection, 0)).toEqual(segmentPoint(intersection, 1));
  });

  it("does not report a planar crossing when the great-circle arcs do not cross", () => {
    const eastWestArc = createSegment(-45, 30, 45, 30);
    const meridianArc = createSegment(0, 25, 0, 35);

    expect(eastWestArc.intersection(meridianArc)).toBeNull();
  });

  it("finds great-circle intersections across the antimeridian", () => {
    const first = createSegment(179, -1, -179, 1);
    const second = createSegment(179, 1, -179, -1);

    const intersection = first.intersection(second);
    const point = segmentPoint(intersection, 0);

    expect(Math.abs(point?.longitude ?? 0)).toBeCloseTo(180, 10);
    expect(point?.latitude).toBeCloseTo(0, 10);
  });

  it("returns the tolerance-limited overlap for a shallow crossing", () => {
    const horizontal = segmentFactory.create(
      factory.create(-1, 0),
      factory.create(1, 0),
    );
    const tenDegreeSlope = Math.tan(Math.PI / 18);
    const diagonal = segmentFactory.create(
      factory.create(-1, -tenDegreeSlope),
      factory.create(1, tenDegreeSlope),
    );

    const overlap = horizontal.intersection(diagonal);

    expect(overlap).not.toBeNull();
    expect(segmentLength(overlap!)).toBeGreaterThan(0);
    expect(segmentLength(overlap!)).toBeLessThan(12);
  });

  it("switches to a point intersection just above the angular tolerance", () => {
    const horizontal = createSegment(-1, 0, 1, 0);
    const angle = 18.1 * Math.PI / 180;
    const halfLongitude = Math.tan(1 * Math.PI / 180);
    const halfLatitude = Math.atan(Math.tan(halfLongitude) * Math.tan(angle));
    const justAboveLimit = createSegment(
      -1,
      -halfLatitude * 180 / Math.PI,
      1,
      halfLatitude * 180 / Math.PI,
    );

    const overlap = horizontal.intersection(justAboveLimit);

    expect(overlap).not.toBeNull();
    expect(segmentPoint(overlap, 0)).toEqual(segmentPoint(overlap, 1));
  });

  it("allows the overlap when the crossing angle equals the configured tolerance", () => {
    const halfLongitude = Math.tan(Math.PI / 180);
    const halfLatitude = Math.atan(
      Math.tan(halfLongitude) * Math.tan(18 * Math.PI / 180),
    );
    const base = createSegment(-1, 0, 1, 0);
    const diagonal = createSegment(
      -1,
      -halfLatitude * 180 / Math.PI,
      1,
      halfLatitude * 180 / Math.PI,
    );
    const measuredAngle = greatCircleAngle(base, diagonal);
    const exactThresholdFactory = new CoordinateFactory(
      6_371_000,
      1,
      measuredAngle,
    );
    const thresholdSegmentFactory = new SegmentFactory(
      6_371_000,
      1,
      measuredAngle,
    );
    const horizontalAtThreshold = thresholdSegmentFactory.create(
      exactThresholdFactory.create(-1, 0),
      exactThresholdFactory.create(1, 0),
    );
    const diagonalAtThreshold = thresholdSegmentFactory.create(
      exactThresholdFactory.create(-1, -halfLatitude * 180 / Math.PI),
      exactThresholdFactory.create(1, halfLatitude * 180 / Math.PI),
    );

    const overlap = horizontalAtThreshold.intersection(diagonalAtThreshold);

    expect(overlap).not.toBeNull();
    expect(segmentLength(overlap!)).toBeGreaterThan(0);
  });

  it("finds the limited overlap when one shallow-crossing segment is much shorter", () => {
    const horizontal = createSegment(-1, 0, 1, 0);
    const tenDegreeSlope = Math.tan(Math.PI / 18);
    const shortDiagonal = createSegment(
      -0.5,
      -0.5 * tenDegreeSlope,
      0.5,
      0.5 * tenDegreeSlope,
    );

    const overlap = horizontal.intersection(shortDiagonal);

    expect(overlap).not.toBeNull();
    expect(segmentLength(overlap!)).toBeGreaterThan(0);
    expect(segmentLength(overlap!)).toBeLessThan(12);
  });

  it("finds the tolerance-limited overlap when the crossing falls outside both segments", () => {
    const tenDegreeSlope = Math.tan(Math.PI / 18);
    const horizontal = segmentFactory.create(
      factory.create(0.00005, 0),
      factory.create(1, 0),
    );
    const diagonal = segmentFactory.create(
      factory.create(0.00005, 0.00005 * tenDegreeSlope),
      factory.create(1, tenDegreeSlope),
    );

    const overlap = horizontal.intersection(diagonal);

    expect(overlap).not.toBeNull();
    expect(segmentLength(overlap!)).toBeGreaterThan(0);
    expect(segmentLength(overlap!)).toBeLessThan(1);
  });

  it("returns a point for an exact intersection of degenerate and regular segments", () => {
    const point = createSegment(0, 0, 0, 0);
    const line = createSegment(-1, 0, 1, 0);

    const overlap = point.intersection(line);

    expect(overlap).not.toBeNull();
    expect(segmentPoint(overlap, 0)).toEqual(segmentPoint(overlap, 1));
    expect(segmentPoint(overlap, 0)).toEqual({ longitude: 0, latitude: 0 });
  });

  it("does not treat a projection onto an extension as an overlap", () => {
    const first = createSegment(0, 0, 1, 0);
    const second = createSegment(2, 0.000001, 3, 0.000001);

    const [secondStart] = second.toPrimitive();
    expect(first.project(factory.create(secondStart.longitude, secondStart.latitude))).toBeNull();
    expect(first.intersection(second)).toBeNull();
  });

  it("handles nearby segments across the antimeridian and at high latitude", () => {
    const acrossAntimeridian = segmentFactory.create(
      factory.create(179.99, 0),
      factory.create(-179.99, 0),
    );
    const nearbyAcrossAntimeridian = segmentFactory.create(
      factory.create(179.99, 0.000005),
      factory.create(-179.99, 0.000005),
    );
    const highLatitude = createSegment(-0.01, 80, 0.01, 80);
    const nearbyHighLatitude = createSegment(-0.01, 80.000005, 0.01, 80.000005);

    expect(acrossAntimeridian.intersection(nearbyAcrossAntimeridian)).not.toBeNull();
    expect(highLatitude.intersection(nearbyHighLatitude)).not.toBeNull();
  });
});
