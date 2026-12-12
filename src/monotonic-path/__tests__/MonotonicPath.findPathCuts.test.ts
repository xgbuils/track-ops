import { describe, expect, it } from "vitest";
import type { Area } from "../../area/Area.ts";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateStep } from "../../coordinate/CoordinateStep.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { MonotonicPath, type InnerPathCuts } from "../MonotonicPath.ts";
import type { BoundaryCut } from "../BoundaryCut.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { assertCut } from "./assertCut.ts";

const RADIUS_METERS = 6_371_000;
const TOLERANCE_METERS = 1;
const ANGLE_TOLERANCE_DEGREES = 18;
const segmentFactory = new SegmentFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
  ANGLE_TOLERANCE_DEGREES,
);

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

function getPathCuts(path: MonotonicPath, area: Area): InnerPathCuts {
  const cuts = path.findPathCuts(area);
  if (cuts === null) {
    throw new Error("Expected the path to intersect the area.");
  }
  return cuts;
}

describe("MonotonicPath.findPathCuts", () => {
  const coordinateFactory = new CoordinateFactory(
    RADIUS_METERS,
    TOLERANCE_METERS,
    18,
  );
  const areaFactory = new AreaFactory(coordinateFactory);
  const listFactory = new ListFactory<Coordinate>();
  const step = new CoordinateStep(1, 1);

  describe("preconditions", () => {
    it("throws when the target area is larger than the path area", () => {
      const path = createPath(
        [
          [0, 0],
          [1, 1],
          [2, 2],
          [3, 3],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const largerArea = areaFactory.create(
        coordinateFactory.create(10, 10),
        coordinateFactory.create(15, 15),
      );

      expect(() => path.findPathCuts(largerArea)).toThrow(RangeError);
    });
  });
  describe("paths with two coordinates", () => {
    describe("diagonal southwest to northeast", () => {
      const expectCutAt = (cut: BoundaryCut, lon: number, lat: number) => {
        expect(cut.coord().isEqual(coordinateFactory.create(lon, lat))).toBe(true);
      };

      it("returns entry and exit cuts when both endpoints are outside", () => {
        const path = createPath(
          [[-1, -1], [3, 3]],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

        const cuts = getPathCuts(path, area);

        expectCutAt(cuts.start(), 0, 0);
        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expectCutAt(cuts.end(), 2, 2);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
      });

      it("marks the start vertex on the border and returns the exit cut", () => {
        const path = createPath(
          [[0, 0], [3, 3]],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expectCutAt(cuts.start(), 0, 0);
        expectCutAt(cuts.end(), 2, 2);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
      });

      it("returns the entry cut and marks the end vertex on the border", () => {
        const path = createPath(
          [[-1, -1], [2, 2]],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

        const cuts = getPathCuts(path, area);

        expectCutAt(cuts.start(), 0, 0);
        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expectCutAt(cuts.end(), 2, 2);
      });

      it("returns no cuts when both endpoints are on the border", () => {
        const path = createPath(
          [[0, 0], [2, 2]],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });
    });

    describe("horizontal paths with two coordinates", () => {
      const horizontalStep = new CoordinateStep(1, 0);
      const horizontalArea = () =>
        areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 0),
        );

      it("returns entry and exit cuts when both endpoints are outside", () => {
        const path = createPath(
          [[-1, 0], [3, 0]],
          horizontalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, horizontalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });

      it("marks the start endpoint on the border when the end is outside", () => {
        const path = createPath(
          [[0, 0], [3, 0]],
          horizontalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, horizontalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });

      it("marks the end endpoint on the border when the start is outside", () => {
        const path = createPath(
          [[-1, 0], [2, 0]],
          horizontalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, horizontalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });

      it("uses both endpoints as cuts when both lie on the border", () => {
        const path = createPath(
          [[0, 0], [2, 0]],
          horizontalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, horizontalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });
    });

    describe("vertical paths from south to north", () => {
      const verticalStep = new CoordinateStep(0, 1);
      const verticalArea = () =>
        areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(0, 2),
        );

      it("returns entry and exit cuts when both endpoints are outside", () => {
        const path = createPath(
          [[0, -1], [0, 3]],
          verticalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, verticalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
      });

      it("marks the start endpoint on the border when the end is outside", () => {
        const path = createPath(
          [[0, 0], [0, 3]],
          verticalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, verticalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
      });

      it("marks the end endpoint on the border when the start is outside", () => {
        const path = createPath(
          [[0, -1], [0, 2]],
          verticalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, verticalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });

      it("uses both endpoints as cuts when both lie on the border", () => {
        const path = createPath(
          [[0, 0], [0, 2]],
          verticalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, verticalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });
    });

    describe("diagonal paths from northwest to southeast", () => {
      const diagonalStep = new CoordinateStep(1, -1);
      const diagonalArea = () =>
        areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

      it("returns entry and exit cuts when both endpoints are outside", () => {
        const path = createPath(
          [[-1, 3], [3, -1]],
          diagonalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, diagonalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });

      it("marks the start endpoint on the border when the end is outside", () => {
        const path = createPath(
          [[0, 2], [3, -1]],
          diagonalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, diagonalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });

      it("marks the end endpoint on the border when the start is outside", () => {
        const path = createPath(
          [[-1, 3], [2, 0]],
          diagonalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, diagonalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });

      it("uses both endpoints as cuts when both lie on the border", () => {
        const path = createPath(
          [[0, 2], [2, 0]],
          diagonalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );

        const cuts = getPathCuts(path, diagonalArea());

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });
    });
  });
  describe("paths with more than two coordinates", () => {
    describe("southwest to northeast", () => {
      it("returns the first and last path coordinates when all coordinates are inside the target area", () => {
        const path = createPath(
          [
            [2, 2],
            [3, 3],
            [4, 4],
            [5, 5],
          ],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const containingArea = areaFactory.create(
          coordinateFactory.create(2, 2),
          coordinateFactory.create(5, 5),
        );

        const cuts = getPathCuts(path, containingArea);

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(path.length - 1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });

      it("finds a start cut when the path begins outside and ends inside the area", () => {
        const path = createPath(
          [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
            [5, 5],
          ],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(2.5, 2.5),
          coordinateFactory.create(5, 5),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(path.length - 1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
        expect(cuts.start()).toBeDefined();
        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(2, 3);
        expect(
          cuts.start().coord().isEqual(coordinateFactory.create(2.5, 2.5)),
        ).toBe(true);
      });

      it("finds an end cut when the path begins inside and exits the area before the end", () => {
        const path = createPath(
          [
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
            [5, 5],
            [6, 6],
          ],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(1, 1),
          coordinateFactory.create(4.5, 4.5),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
        expect(cuts.start().coord().isEqual(path.first())).toBe(true);
        expect(cuts.end()).toBeDefined();
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(3, 4);
        expect(
          cuts.end().coord().isEqual(coordinateFactory.create(4.5, 4.5)),
        ).toBe(true);
      });

      it("finds both start and end cuts when the path crosses through the area", () => {
        const path = createPath(
          [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
            [5, 5],
            [6, 6],
          ],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(1.5, 1.5),
          coordinateFactory.create(4.5, 4.5),
        );

        const cuts = getPathCuts(path, area);

        expect(cuts.start()).toBeDefined();
        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(1, 2);
        expect(
          cuts.start().coord().isEqual(coordinateFactory.create(1.5, 1.5)),
        ).toBe(true);

        expect(cuts.end()).toBeDefined();
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(4, 5);
        expect(
          cuts.end().coord().isEqual(coordinateFactory.create(4.5, 4.5)),
        ).toBe(true);
      });

      it("records atIndex when a path coordinate lies directly on the area border", () => {
        const path = createPath(
          [
            [0, 0],
            [2, 2],
            [3, 3],
            [4, 4],
          ],
          step,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area: Area = areaFactory.create(
          coordinateFactory.create(2, 2),
          coordinateFactory.create(4, 4),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(2, 2))).toBe(
          true,
        );
        assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(path.length - 1);
        expect(cuts.end().coord().isEqual(path.last())).toBe(true);
      });
    });

    describe("horizontal west to east", () => {
      it("finds horizontal cuts in a path with more than two coordinates", () => {
        const horizontalStep = new CoordinateStep(1, 0);
        const path = createPath(
          [[-1, 0], [0.5, 0], [1.5, 0], [3, 0]],
          horizontalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 0),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(2, 3);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });
    });

    describe("vertical south to north", () => {
      it("finds vertical cuts in a path with more than two coordinates", () => {
        const verticalStep = new CoordinateStep(0, 1);
        const path = createPath(
          [[0, -1], [0, 0.5], [0, 1.5], [0, 3]],
          verticalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(0, 2),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 0))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(2, 3);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
      });
    });

    describe("northwest to southeast", () => {
      it("finds diagonal cuts in a northwest-to-southeast path with more than two coordinates", () => {
        const diagonalStep = new CoordinateStep(1, -1);
        const path = createPath(
          [[-1, 3], [0.5, 1.5], [1.5, 0.5], [3, -1]],
          diagonalStep,
          coordinateFactory,
          areaFactory,
          listFactory,
        );
        const area = areaFactory.create(
          coordinateFactory.create(0, 0),
          coordinateFactory.create(2, 2),
        );

        const cuts = getPathCuts(path, area);

        assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(0, 1);
        expect(cuts.start().coord().isEqual(coordinateFactory.create(0, 2))).toBe(true);
        assertCut(cuts.end(), path, segmentFactory).toBeBetweenIndices(2, 3);
        expect(cuts.end().coord().isEqual(coordinateFactory.create(2, 0))).toBe(true);
      });
    });
  });
  describe("MonotonicPath.findPathCuts - tolerance handling", () => {
    const EARTH_RADIUS_METERS = 6_371_000;
    const TOLERANCE_METERS = 5;
    const coordinateFactory = new CoordinateFactory(
      EARTH_RADIUS_METERS,
      TOLERANCE_METERS,
      18,
    );
    const areaFactory = new AreaFactory(coordinateFactory);
    const listFactory = new ListFactory<Coordinate>();
    const step = new CoordinateStep(1, 1);

    it("detects atIndex when a coordinate is slightly outside the area but within tolerance", () => {
      // At lat=0, 0.00001 deg is ~1.11m (< 5m tolerance).
      // (1.99999, 2) is numerically outside [2..5, 2..5] (#isInner is false),
      // but Area.isBorder returns true because its projection (2, 2) is within tolerance.
      const nearBorderCoord = coordinateFactory.create(1.99999, 2);
      const path = createPath(
        [
          [0, 0],
          [1.99999, 2],
          [3, 3],
          [4, 4],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const area = areaFactory.create(
        coordinateFactory.create(2, 2),
        coordinateFactory.create(4, 4),
      );

      const cuts = getPathCuts(path, area);

      expect(cuts.start()).toBeDefined();
      assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(1);
      expect(cuts.start().coord().isEqual(nearBorderCoord)).toBe(true);
      assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(path.length - 1);
      expect(cuts.end().coord().isEqual(path.last())).toBe(true);
    });

    it("interpolates instead of recording atIndex when the offset exceeds tolerance", () => {
      // At lat=0, 0.0001 deg is ~11.1m (> 5m tolerance), so isBorder is false.
      const path = createPath(
        [
          [0, 0],
          [1.9999, 2],
          [3, 3],
          [4, 4],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const area = areaFactory.create(
        coordinateFactory.create(2, 2),
        coordinateFactory.create(4, 4),
      );

      const cuts = getPathCuts(path, area);

      expect(cuts.start()).toBeDefined();
      assertCut(cuts.start(), path, segmentFactory).toBeBetweenIndices(1, 2);
    });

    it("uses the path endpoints when the path lies inside the area within tolerance", () => {
      const path = createPath(
        [
          [1.99999, 2],
          [3, 3],
          [4, 4],
        ],
        step,
        coordinateFactory,
        areaFactory,
        listFactory,
      );
      const area = areaFactory.create(
        coordinateFactory.create(2, 2),
        coordinateFactory.create(4, 4),
      );

      // Since (1.99999, 2) is within tolerance of the border, area.includes(first) is true.
      const cuts = getPathCuts(path, area);

      assertCut(cuts.start(), path, segmentFactory).toBeExactlyAtIndex(0);
      expect(cuts.start().coord().isEqual(path.first())).toBe(true);
      assertCut(cuts.end(), path, segmentFactory).toBeExactlyAtIndex(path.length - 1);
      expect(cuts.end().coord().isEqual(path.last())).toBe(true);
    });
  });
});
