import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { BoundaryCut } from "../../monotonic-path/BoundaryCut.ts";
import { MonotonicPathCursorFactory } from "../../monotonic-path/MonotonicPathCursorFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPathBuilderFactory } from "../MonotonicPathBuilderFactory.ts";
import { Path } from "../Path.ts";
import { PathBuilder } from "../PathBuilder.ts";
import { PathCut } from "../PathCut.ts";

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

describe("Path", () => {
  it("exposes its monotonic subpaths by index and count", () => {
    const path = buildPath([[0, 0], [1, 0], [1, 1]]);

    expect(path.length).toBe(2);
    expect(path.get(0).toPrimitive()).toEqual([
      { longitude: 0, latitude: 0 },
      { longitude: 1, latitude: 0 },
    ]);
    expect(path.get(1).toPrimitive()).toEqual([
      { longitude: 1, latitude: 0 },
      { longitude: 1, latitude: 1 },
    ]);
  });

  it("finds the subpaths that overlap a given monotonic path", () => {
    const path = buildPath([[0, 0], [1, 0], [1, 1]]);
    const other = buildPath([[0, 0], [1, 0]]);

    const overlaps = path.findOverlappingSubpaths(other.get(0));

    expect(overlaps.map(({ subpathIndex }) => subpathIndex)).toEqual([0]);
  });

  it("slices between its first and last cuts into an equivalent path", () => {
    const path = buildPath([[0, 0], [1, 0], [1, 1]]);

    const sliced = path.slice(path.firstCut(), path.lastCut());

    expect(sliced.length).toBe(2);
    expect(sliced.get(0).toPrimitive()).toEqual([
      { longitude: 0, latitude: 0 },
      { longitude: 1, latitude: 0 },
    ]);
    expect(sliced.get(1).toPrimitive()).toEqual([
      { longitude: 1, latitude: 0 },
      { longitude: 1, latitude: 1 },
    ]);
  });

  it("slices a monotonic subpath at an interior vertex", () => {
    const path = buildPath([[0, 0], [1, 0], [2, 0]]);
    const cut = new PathCut(
      0,
      BoundaryCut.atIndex(1, path.get(0).get(1)),
    );

    const sliced = path.slice(path.firstCut(), cut);

    expect(sliced.length).toBe(1);
    expect(sliced.get(0).toPrimitive()).toEqual([
      { longitude: 0, latitude: 0 },
      { longitude: 1, latitude: 0 },
    ]);
  });

  it("rejects a path whose monotonic subpaths are not connected", () => {
    const first = buildPath([[0, 0], [1, 0]]);
    const second = buildPath([[2, 0], [3, 0]]);

    expect(
      () => new Path(
        [first.get(0), second.get(0)],
        monotonicPathBuilderFactory,
      ),
    ).toThrow(RangeError);
  });
});
