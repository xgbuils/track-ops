import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPath } from "../MonotonicPath.ts";

const segmentFactory = new SegmentFactory(6_371_000, 1, 18);

function createPath(
  points: Array<[number, number]>,
  coordinateFactory: CoordinateFactory,
  areaFactory: AreaFactory,
  listFactory: ListFactory<Coordinate>,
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
  );
}

describe("MonotonicPath public methods", () => {
  const EARTH_RADIUS_METERS = 6_371_000;
  const TOLERANCE_METERS = 1;
  const coordinateFactory = new CoordinateFactory(
    EARTH_RADIUS_METERS,
    TOLERANCE_METERS,
  );
  const areaFactory = new AreaFactory(
    EARTH_RADIUS_METERS,
    TOLERANCE_METERS,
    coordinateFactory,
  );
  const listFactory = new ListFactory<Coordinate>();

  describe("constructor", () => {
    it("throws when given fewer than two coordinates", () => {
      const emptyCoords = listFactory.create([]);
      const area = areaFactory.create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(5, 5),
      );

      expect(
        () => new MonotonicPath(
          emptyCoords,
          area,
          areaFactory,
          segmentFactory,
        ),
      ).toThrow(RangeError);
    });

    it("throws when given only one coordinate", () => {
      const singleCoord = listFactory.create([coordinateFactory.create(0, 0)]);
      const area = areaFactory.create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(0, 0),
      );

      expect(
        () => new MonotonicPath(
          singleCoord,
          area,
          areaFactory,
          segmentFactory,
        ),
      ).toThrow(RangeError);
    });
  });

  describe("first, last and length", () => {
    it("exposes first, last and length for a path", () => {
      const path = createPath(
        [
          [0, 1],
          [2, 3],
          [4, 5],
        ],
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path.length).toBe(3);
      expect(path.first().isEqual(coordinateFactory.create(0, 1))).toBe(true);
      expect(path.last().isEqual(coordinateFactory.create(4, 5))).toBe(true);
    });
  });

  describe("normalize", () => {
    it("returns the same path instance when step is not negative", () => {
      const path = createPath(
        [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path.normalize()).toBe(path);
    });

    it("reverses coordinates and step when step is negative", () => {
      const path = createPath(
        [
          [4, 4],
          [2, 2],
          [0, 0],
        ],
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      const normalized = path.normalize();

      expect(normalized).not.toBe(path);
      expect(normalized.length).toBe(3);
      expect(normalized.first().isEqual(coordinateFactory.create(0, 0))).toBe(
        true,
      );
      expect(normalized.last().isEqual(coordinateFactory.create(4, 4))).toBe(
        true,
      );
    });
  });

  describe("toPrimitive", () => {
    it("returns primitive coordinate objects in order", () => {
      const path = createPath(
        [
          [1, 2],
          [1, 3],
        ],
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path.toPrimitive()).toEqual([
        { longitude: 1, latitude: 2 },
        { longitude: 1, latitude: 3 },
      ]);
    });

    it("throws when constructing a path with fewer than two coordinates", () => {
      const emptyCoords = listFactory.create([]);
      const area = areaFactory.create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(1, 1),
      );
      expect(
        () => new MonotonicPath(
          emptyCoords,
          area,
          areaFactory,
          segmentFactory,
        ),
      ).toThrow(RangeError);
    });
  });
});
