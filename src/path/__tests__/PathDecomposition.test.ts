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
import { PathDecomposer } from "../PathDecomposer.ts";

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

function pathCoords(path: Path): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  for (let index = 0; index < path.length; index++) {
    for (const { longitude, latitude } of path.get(index).toPrimitive()) {
      if (
        coords.length === 0
        || coords[coords.length - 1][0] !== longitude
        || coords[coords.length - 1][1] !== latitude
      ) {
        coords.push([longitude, latitude]);
      }
    }
  }
  return coords;
}

function expectPathClose(
  path: Path,
  expected: Array<[number, number]>,
): void {
  const coords = pathCoords(path);
  expect(coords).toHaveLength(expected.length);
  for (let index = 0; index < expected.length; index++) {
    expect(coords[index][0]).toBeCloseTo(expected[index][0], 4);
    expect(coords[index][1]).toBeCloseTo(expected[index][1], 4);
  }
}

describe("PathDecomposition", () => {
  it("splits both paths at a partial overlap", () => {
    const trackPath = buildPath([[0, 0], [2, 0]]);
    const existing = buildPath([[1, 0], [3, 0]]);

    const decomposition = new PathDecomposer().resolve(
      { references: [{ path: trackPath, direction: "forward" }] },
      [existing],
    );

    expect([...decomposition.deletedPaths()]).toEqual([existing]);
    const inserted = [...decomposition.insertedPaths()];
    expect(inserted).toHaveLength(3);
    expectPathClose(inserted[0], [[0, 0], [1, 0]]);
    expectPathClose(inserted[1], [[1, 0], [2, 0]]);
    expectPathClose(inserted[2], [[2, 0], [3, 0]]);

    const [replacement] = [...decomposition.replacements()];
    expect(replacement.existing).toBe(existing);
    expect(replacement.pieces).toHaveLength(2);
    expectPathClose(replacement.pieces[0], [[1, 0], [2, 0]]);
    expectPathClose(replacement.pieces[1], [[2, 0], [3, 0]]);

    const newTrack = [...decomposition.newTrack()];
    expect(newTrack).toHaveLength(2);
    expectPathClose(newTrack[0].path, [[0, 0], [1, 0]]);
    expect(newTrack[0].direction).toBe("forward");
    expectPathClose(newTrack[1].path, [[1, 0], [2, 0]]);
    expect(newTrack[1].direction).toBe("forward");
    expect([...decomposition]).toHaveLength(4);
  });

  it("references an existing path directly when it is fully overlapped", () => {
    const trackPath = buildPath([[0, 0], [2, 0]]);
    const existing = buildPath([[0, 0], [2, 0]]);

    const decomposition = new PathDecomposer().resolve(
      { references: [{ path: trackPath, direction: "forward" }] },
      [existing],
    );

    expect([...decomposition.deletedPaths()]).toEqual([]);
    expect([...decomposition.insertedPaths()]).toEqual([]);

    const [reference] = [...decomposition.newTrack()];
    expect(reference.path).toBe(existing);
    expect(reference.direction).toBe("forward");
  });

  it("reverses the direction of a fully overlapped path when needed", () => {
    const trackPath = buildPath([[0, 0], [2, 0]]);
    const existing = buildPath([[0, 0], [2, 0]]);

    const decomposition = new PathDecomposer().resolve(
      { references: [{ path: trackPath, direction: "reverse" }] },
      [existing],
    );

    const [reference] = [...decomposition.newTrack()];
    expect(reference.path).toBe(existing);
    expect(reference.direction).toBe("reverse");
  });

  it("turns a disjoint track into a single new path", () => {
    const trackPath = buildPath([[0, 0], [1, 0]]);
    const existing = buildPath([[2, 0], [3, 0]]);

    const decomposition = new PathDecomposer().resolve(
      { references: [{ path: trackPath, direction: "forward" }] },
      [existing],
    );

    expect([...decomposition.deletedPaths()]).toEqual([]);
    const inserted = [...decomposition.insertedPaths()];
    expect(inserted).toHaveLength(1);
    expectPathClose(inserted[0], [[0, 0], [1, 0]]);

    const [reference] = [...decomposition.newTrack()];
    expectPathClose(reference.path, [[0, 0], [1, 0]]);
    expect(reference.direction).toBe("forward");
  });
});
