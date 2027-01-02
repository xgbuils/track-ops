import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { BoundaryCut } from "../BoundaryCut.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathBuilder } from "../MonotonicPathBuilder.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";

const EARTH_RADIUS_METERS = 6_371_000;
const TOLERANCE_METERS = 1;
const ANGLE_TOLERANCE_DEGREES = 18;

const coordinateFactory = new CoordinateFactory(
  EARTH_RADIUS_METERS,
  TOLERANCE_METERS,
);
const areaFactory = new AreaFactory(
  EARTH_RADIUS_METERS,
  TOLERANCE_METERS,
  coordinateFactory,
);
const segmentFactory = new SegmentFactory(
  EARTH_RADIUS_METERS,
  TOLERANCE_METERS,
  ANGLE_TOLERANCE_DEGREES,
);
const listFactory = new ListFactory<Coordinate>();
const cursorFactory = new MonotonicPathCursorFactory(segmentFactory);

function createPath(points: Array<[number, number]>): MonotonicPath {
  const builder = new MonotonicPathBuilder(
    coordinateFactory.create(points[0][0], points[0][1]),
    coordinateFactory.create(points[1][0], points[1][1]),
    listFactory,
    areaFactory,
    segmentFactory,
    cursorFactory,
  );
  for (let index = 2; index < points.length; index++) {
    expect(builder.add(coordinateFactory.create(points[index][0], points[index][1])))
      .toBe(true);
  }
  return builder.build();
}

function expectSegment(
  actual: ReturnType<SegmentFactory["create"]>,
  expected: ReturnType<SegmentFactory["create"]>,
): void {
  const [actualStart, actualEnd] = actual.toPrimitive();
  const [expectedStart, expectedEnd] = expected.toPrimitive();
  expect(actualStart.longitude).toBeCloseTo(expectedStart.longitude, 12);
  expect(actualStart.latitude).toBeCloseTo(expectedStart.latitude, 12);
  expect(actualEnd.longitude).toBeCloseTo(expectedEnd.longitude, 12);
  expect(actualEnd.latitude).toBeCloseTo(expectedEnd.latitude, 12);
}

describe("MonotonicPathCursorFactory", () => {
  const path = createPath([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ]);

  it("creates a cursor that starts at a segment cut", () => {
    const cut = BoundaryCut.between(1, 2, coordinateFactory.create(1.5, 0), 0.5);

    const cursor = cursorFactory.create(path, cut);

    expectSegment(
      cursor.toSegment(),
      segmentFactory.create(coordinateFactory.create(1.5, 0), path.get(2)),
    );
  });

  it("creates a cursor that ends at the last vertex", () => {
    const lastIndex = path.length - 1;
    const cut = BoundaryCut.atIndex(lastIndex, path.get(lastIndex));

    const cursor = cursorFactory.create(path, cut);

    expectSegment(
      cursor.toSegment(),
      segmentFactory.create(path.get(lastIndex - 1), path.get(lastIndex)),
    );
  });

  it("creates a cursor that starts at an inner vertex", () => {
    const cut = BoundaryCut.atIndex(1, path.get(1));

    const cursor = cursorFactory.create(path, cut);

    expectSegment(
      cursor.toSegment(),
      segmentFactory.create(path.get(1), path.get(2)),
    );
  });
});
