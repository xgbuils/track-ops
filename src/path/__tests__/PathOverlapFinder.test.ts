import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { MonotonicPathCursorFactory } from "../../monotonic-path/MonotonicPathCursorFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPathBuilderFactory } from "../MonotonicPathBuilderFactory.ts";
import type { Path } from "../Path.ts";
import { PathBuilder } from "../PathBuilder.ts";
import { PathOverlapFinder } from "../PathOverlapFinder.ts";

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
const monotonicPathBuilderFactory = new MonotonicPathBuilderFactory(
  listFactory,
  areaFactory,
  segmentFactory,
  cursorFactory,
);

function buildPath(points: Array<[number, number]>): Path {
  const builder = new PathBuilder(
    coordinateFactory.create(points[0][0], points[0][1]),
    coordinateFactory.create(points[1][0], points[1][1]),
    monotonicPathBuilderFactory,
  );
  for (let index = 2; index < points.length; index++) {
    builder.add(
      coordinateFactory.create(points[index][0], points[index][1]),
    );
  }
  return builder.build();
}

describe("PathOverlapFinder", () => {
  const finder = new PathOverlapFinder();

  it("reports the overlapping subpath pairs for identical paths", () => {
    const pathA = buildPath([[0, 0], [1, 0], [1, 1]]);
    const pathB = buildPath([[0, 0], [1, 0], [1, 1]]);

    const result = finder.resolve(pathA, pathB);

    expect(result.overlaps.map(({ subpathA, subpathB }) => [subpathA, subpathB]))
      .toEqual([[0, 0], [1, 1]]);
    expect(result.nonOverlappingA).toEqual([]);
    expect(result.nonOverlappingB).toEqual([]);
  });

  it("marks the unmatched subpaths as non-overlapping", () => {
    const pathA = buildPath([[0, 0], [1, 0], [1, 1]]);
    const pathB = buildPath([[0, 0], [1, 0]]);

    const result = finder.resolve(pathA, pathB);

    expect(result.overlaps).toHaveLength(1);
    expect(result.overlaps[0]).toMatchObject({ subpathA: 0, subpathB: 0 });
    expect(result.nonOverlappingA).toEqual([1]);
    expect(result.nonOverlappingB).toEqual([]);
  });

  it("returns no overlaps when the paths are disjoint", () => {
    const pathA = buildPath([[0, 0], [1, 0]]);
    const pathB = buildPath([[2, 0], [3, 0]]);

    const result = finder.resolve(pathA, pathB);

    expect(result.overlaps).toEqual([]);
    expect(result.nonOverlappingA).toEqual([0]);
    expect(result.nonOverlappingB).toEqual([0]);
  });
});
