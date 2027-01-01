import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathBuilder } from "../MonotonicPathBuilder.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";
import { MonotonicPathOverlapFinder } from "../MonotonicPathOverlapFinder.ts";

describe("MonotonicPathOverlapFinder", () => {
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
  const finder = new MonotonicPathOverlapFinder(
    areaFactory,
    segmentFactory,
    cursorFactory,
  );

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
      builder.add(coordinateFactory.create(points[index][0], points[index][1]));
    }
    return builder.build();
  }

  it("resolves the overlapping cuts between two monotonic paths", () => {
    const pathA = createPath([[0, 0], [0.003, 0]]);
    const pathB = createPath([[0.001, 0], [0.004, 0]]);

    const overlaps = finder.resolve(pathA, pathB);

    expect(overlaps).toHaveLength(1);
  });

  it("returns no cuts when the paths do not overlap", () => {
    const pathA = createPath([[0, 0], [0.001, 0]]);
    const pathB = createPath([[0.002, 0], [0.003, 0]]);

    expect(finder.resolve(pathA, pathB)).toEqual([]);
  });
});
