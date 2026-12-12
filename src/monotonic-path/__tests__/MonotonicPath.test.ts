import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { CoordinateStep } from "../../coordinate/CoordinateStep.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPath } from "../MonotonicPath.ts";

const segmentFactory = new SegmentFactory(6_371_000, 1, 18);

function createPath(
  points: Array<[number, number]>,
  step: CoordinateStep,
  coordinateFactory: CoordinateFactory,
  areaFactory: AreaFactory,
  listFactory: ListFactory<Coordinate>,
): MonotonicPath {
  const coordinates = points.map(([lon, lat]) =>
    coordinateFactory.create(lon, lat),
  );
  const coords = listFactory.create(coordinates);
  const area = areaFactory.create(coords.first(), coords.last());
  return new MonotonicPath(coords, step, area, areaFactory, segmentFactory);
}

describe("MonotonicPath public methods", () => {
  const EARTH_RADIUS_METERS = 6_371_000;
  const TOLERANCE_METERS = 1;
  const coordinateFactory = new CoordinateFactory(
    EARTH_RADIUS_METERS,
    TOLERANCE_METERS,
    18,
  );
  const areaFactory = new AreaFactory(coordinateFactory);
  const listFactory = new ListFactory<Coordinate>();

  describe("constructor", () => {
    const step = new CoordinateStep(1, 1);

    it("throws when given fewer than two coordinates", () => {
      const emptyCoords = listFactory.create([]);
      const area = areaFactory.create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(5, 5),
      );

      expect(
        () => new MonotonicPath(
          emptyCoords,
          step,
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
          step,
          area,
          areaFactory,
          segmentFactory,
        ),
      ).toThrow(RangeError);
    });
  });

  describe("first, last, length and getArea", () => {
    it("exposes first, last, length and bounding area for a path", () => {
      const step = new CoordinateStep(1, 1);
      const path = createPath(
        [
          [0, 1],
          [2, 3],
          [4, 5],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path.length).toBe(3);
      expect(path.first().isEqual(coordinateFactory.create(0, 1))).toBe(true);
      expect(path.last().isEqual(coordinateFactory.create(4, 5))).toBe(true);
      expect(path.getArea().includes(coordinateFactory.create(2, 3))).toBe(true);
    });
  });

  describe("normalize", () => {
    it("returns the same path instance when step is not negative", () => {
      const step = new CoordinateStep(1, 0);
      const path = createPath(
        [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path.normalize()).toBe(path);
    });

    it("reverses coordinates and step when step is negative", () => {
      const negativeStep = new CoordinateStep(-1, -1);
      const path = createPath(
        [
          [4, 4],
          [2, 2],
          [0, 0],
        ],
        negativeStep,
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
      expect(normalized.isEqualStep(path)).toBe(false);
    });
  });

  describe("isEqualStep", () => {
    it("returns true when both paths share the same CoordinateStep", () => {
      const step = new CoordinateStep(1, 0);
      const path1 = createPath(
        [
          [0, 0],
          [1, 0],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const path2 = createPath(
        [
          [5, 5],
          [6, 5],
        ],
        new CoordinateStep(1, 0),
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(path1.isEqualStep(path2)).toBe(true);
    });

    it("returns false when steps differ or have opposite directions", () => {
      const eastPath = createPath(
        [
          [0, 0],
          [1, 0],
        ],
        new CoordinateStep(1, 0),
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const westPath = createPath(
        [
          [1, 0],
          [0, 0],
        ],
        new CoordinateStep(-1, 0),
        coordinateFactory,
        areaFactory,
        listFactory,
      );

      expect(eastPath.isEqualStep(westPath)).toBe(false);
    });
  });

  describe("toPrimitive", () => {
    it("returns primitive coordinate objects in order", () => {
      const step = new CoordinateStep(0, 1);
      const path = createPath(
        [
          [1, 2],
          [1, 3],
        ],
        step,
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
      const step = new CoordinateStep(0, 1);
      const emptyCoords = listFactory.create([]);
      const area = areaFactory.create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(1, 1),
      );
      expect(
        () => new MonotonicPath(
          emptyCoords,
          step,
          area,
          areaFactory,
          segmentFactory,
        ),
      ).toThrow(RangeError);
    });
  });
});
