import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { MonotonicPathCursorFactory } from "../../monotonic-path/MonotonicPathCursorFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPathBuilderFactory } from "../MonotonicPathBuilderFactory.ts";
import { PathBuilder } from "../PathBuilder.ts";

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

function buildPath(points: Array<[number, number]>) {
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

describe("PathBuilder", () => {
  it("builds a single subpath for collinear coordinates", () => {
    const path = buildPath([[0, 0], [1, 0], [2, 0]]);

    expect(path.length).toBe(1);
    expect(path.get(0).toPrimitive()).toEqual([
      { longitude: 0, latitude: 0 },
      { longitude: 1, latitude: 0 },
      { longitude: 2, latitude: 0 },
    ]);
  });

  it("splits the path into connected monotonic subpaths when the direction changes", () => {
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

  it("keeps the shared vertex between consecutive subpaths", () => {
    const path = buildPath([[0, 0], [1, 0], [1, 1]]);

    expect(path.get(0).last().isEqual(path.get(1).first())).toBe(true);
  });

  it("builds connected subpaths when the direction reverses", () => {
    const path = buildPath([[0, 0], [1, 0], [0, 0]]);

    expect(path.length).toBe(2);
    expect(path.get(0).last().isEqual(path.get(1).last())).toBe(true);
  });

  it("builds a valid path from the two constructor coordinates", () => {
    const builder = new PathBuilder(
      coordinateFactory.create(0, 0),
      coordinateFactory.create(1, 0),
      monotonicPathBuilderFactory,
    );

    const path = builder.build();

    expect(path.length).toBe(1);
    expect(path.get(0).toPrimitive()).toEqual([
      { longitude: 0, latitude: 0 },
      { longitude: 1, latitude: 0 },
    ]);
  });
});
