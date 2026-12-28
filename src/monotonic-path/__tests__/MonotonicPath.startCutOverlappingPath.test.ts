import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathBuilder } from "../MonotonicPathBuilder.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";
import { createAsserter } from "./assertCut.ts";

const RADIUS_METERS = 6_371_000;
const TOLERANCE_METERS = 1;
const ANGLE_TOLERANCE_DEGREES = 18;

const coordinateFactory = new CoordinateFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
);
const areaFactory = new AreaFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
  coordinateFactory,
);
const listFactory = new ListFactory<Coordinate>();
const segmentFactory = new SegmentFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
  ANGLE_TOLERANCE_DEGREES,
);
const cursorFactory = new MonotonicPathCursorFactory(segmentFactory);
const { assertCut } = createAsserter(segmentFactory);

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
    const added = builder.add(
      coordinateFactory.create(points[index][0], points[index][1]),
    );
    expect(added).toBe(true);
  }
  return builder.build();
}

describe("MonotonicPath.startCutOverlappingPath", () => {
  it("returns null when the paths are too far apart to overlap within tolerance", () => {
    const path = createPath([[0, 0], [0.001, 0]]);
    const other = createPath([[0.01, 0], [0.011, 0]]);

    expect(path.startCutOverlappingPath(other)).toBeNull();
  });

  it("returns the first vertex when the path starts inside the overlapping region", () => {
    const path = createPath([[0, 0], [0.001, 0], [0.002, 0]]);
    const other = createPath([[0, 0], [0.001, 0], [0.002, 0]]);

    const cut = path.startCutOverlappingPath(other);
    if (cut === null) {
      throw new Error("Expected an overlapping start cut.");
    }
    assertCut(cut, path).toBeExactlyAtIndex(0);
    expect(cut.coord().isEqual(path.first())).toBe(true);
  });

  it("returns the entry cut when the path starts outside the overlapping region", () => {
    const path = createPath([[0, 0], [0.001, 0], [0.002, 0]]);
    const other = createPath([[0.0005, 0], [0.0015, 0]]);

    const cut = path.startCutOverlappingPath(other);
    if (cut === null) {
      throw new Error("Expected an overlapping start cut.");
    }
    assertCut(cut, path).toBeBetweenIndices(0, 1);
  });

  it("falls back to the first vertex when the overlapping region does not touch the path", () => {
    const path = createPath([[0, 0], [3, 3]]);
    const other = createPath([[2, 0], [3, 1]]);

    const cut = path.startCutOverlappingPath(other);
    if (cut === null) {
      throw new Error("Expected an overlapping start cut.");
    }
    assertCut(cut, path).toBeExactlyAtIndex(0);
    expect(cut.coord().isEqual(path.first())).toBe(true);
  });
});
