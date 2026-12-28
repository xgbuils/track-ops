import { describe, expect, it } from "vitest";
import type { Area } from "../../area/Area.ts";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";
import { PathCrossingSearch } from "../PathCrossingSearch.ts";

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

function createPath(
  points: Array<[number, number]>,
): MonotonicPath {
  const coordinates = points.map(([lon, lat]) =>
    coordinateFactory.create(lon, lat),
  );
  const coords = listFactory.create(coordinates);
  const area = areaFactory.create(coords.first(), coords.last());
  return new MonotonicPath(
    coords,
    area,
    areaFactory,
    segmentFactory,
    cursorFactory,
  );
}

function createSearch(
  points: Array<[number, number]>,
  targetArea: Area,
): PathCrossingSearch {
  return new PathCrossingSearch(createPath(points), targetArea, areaFactory);
}

function areaBetween(
  southWest: [number, number],
  northEast: [number, number],
): Area {
  return areaFactory.create(
    coordinateFactory.create(...southWest),
    coordinateFactory.create(...northEast),
  );
}

describe("PathCrossingSearch", () => {
  describe("findCutCandidate", () => {
    it("returns the first vertex when the path starts inside the area", () => {
      const search = createSearch(
        [[2, 2], [3, 3], [4, 4], [5, 5]],
        areaBetween([2, 2], [5, 5]),
      );

      expect(search.findCutCandidate()).toEqual({
        kind: "insideVertex",
        index: 0,
      });
    });

    it("returns the last vertex when only the path end is inside the area", () => {
      const search = createSearch(
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
        areaBetween([2.5, 2.5], [5, 5]),
      );

      expect(search.findCutCandidate()).toEqual({
        kind: "insideVertex",
        index: 5,
      });
    });

    it("finds a middle vertex inside the area", () => {
      const search = createSearch(
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6]],
        areaBetween([1.5, 1.5], [4.5, 4.5]),
      );

      expect(search.findCutCandidate()).toEqual({
        kind: "insideVertex",
        index: 3,
      });
    });

    it("returns the crossing segment when both endpoints are outside", () => {
      const search = createSearch(
        [[-1, -1], [3, 3]],
        areaBetween([0, 0], [2, 2]),
      );

      expect(search.findCutCandidate()).toEqual({
        kind: "segment",
        beforeIndex: 0,
        afterIndex: 1,
      });
    });

    it("narrows to the crossing segment when no vertex is inside", () => {
      const search = createSearch(
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
        areaBetween([2.5, 2.5], [2.6, 2.6]),
      );

      expect(search.findCutCandidate()).toEqual({
        kind: "segment",
        beforeIndex: 2,
        afterIndex: 3,
      });
    });

    it("returns null when the path does not overlap the area", () => {
      const search = createSearch(
        [[0, 0], [1, 1], [2, 2]],
        areaBetween([5, 5], [6, 6]),
      );

      expect(search.findCutCandidate()).toBeNull();
    });
  });

  describe("findBoundaryIndices", () => {
    const path: Array<[number, number]> = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 5],
      [6, 6],
    ];
    const area = areaBetween([1.5, 1.5], [4.5, 4.5]);

    it("finds the entry boundary towards the path start", () => {
      const search = createSearch(path, area);

      expect(search.findBoundaryIndices(3, 0)).toEqual({
        insideIndex: 2,
        outsideIndex: 1,
      });
    });

    it("finds the exit boundary towards the path end", () => {
      const search = createSearch(path, area);

      expect(search.findBoundaryIndices(3, 6)).toEqual({
        insideIndex: 4,
        outsideIndex: 5,
      });
    });
  });
});
