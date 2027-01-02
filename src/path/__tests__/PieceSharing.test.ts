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
import { PathPiece } from "../PathPiece.ts";
import { PieceSharing } from "../PieceSharing.ts";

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

function buildPiece(points: Array<[number, number]>): PathPiece {
  const path = buildPath(points);
  return new PathPiece(path, path.firstCut(), path.lastCut());
}

describe("PieceSharing", () => {
  it("records a mutual link between two pieces", () => {
    const first = buildPiece([[0, 0], [1, 0]]);
    const second = buildPiece([[1, 0], [2, 0]]);
    const sharing = new PieceSharing();

    sharing.link(first, second);

    expect(sharing.isShared(first)).toBe(true);
    expect(sharing.isShared(second)).toBe(true);
    expect(sharing.sharedWith(first)).toBe(second);
    expect(sharing.sharedWith(second)).toBe(first);
  });

  it("reports an unlinked piece as not shared", () => {
    const piece = buildPiece([[0, 0], [1, 0]]);
    const sharing = new PieceSharing();

    expect(sharing.isShared(piece)).toBe(false);
    expect(sharing.sharedWith(piece)).toBeNull();
  });
});
