import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathBuilder } from "../MonotonicPathBuilder.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";
import type { OverlappingPathCuts } from "../OverlappingPathCutsBuilder.ts";
import { createAsserter } from "./assertCut.ts";

describe("MonotonicPath.findOverlappedPaths", () => {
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
  const { assertCut } = createAsserter(segmentFactory);
  const listFactory = new ListFactory<Coordinate>();
  const cursorFactory = new MonotonicPathCursorFactory(segmentFactory);

  function createPath(points: Array<[number, number]>): MonotonicPath {
    const monotonicPathBuilder = new MonotonicPathBuilder(
      coordinateFactory.create(points[0][0], points[0][1]),
      coordinateFactory.create(points[1][0], points[1][1]),
      listFactory,
      areaFactory,
      segmentFactory,
      cursorFactory,
    );
    for (let i = 2; i < points.length; i++) {
      const added = monotonicPathBuilder.add(
        coordinateFactory.create(points[i][0], points[i][1]),
      );
      expect(added).toBe(true);
    }
    return monotonicPathBuilder.build();
  }

  function rotatePath(path: MonotonicPath, angleDegrees: number): MonotonicPath {
    const points = path.toPrimitive();
    const first = points[0];
    const last = points[points.length - 1];
    const midpointLongitude = (first.longitude + last.longitude) / 2;
    const midpointLatitude = (first.latitude + last.latitude) / 2;
    const angleRadians = angleDegrees * Math.PI / 180;
    const cosine = Math.cos(angleRadians);
    const sine = Math.sin(angleRadians);

    return createPath(points.map(({ longitude, latitude }) => {
      const longitudeFromMidpoint = longitude - midpointLongitude;
      const latitudeFromMidpoint = latitude - midpointLatitude;

      return [
        midpointLongitude
          + longitudeFromMidpoint * cosine
          - latitudeFromMidpoint * sine,
        midpointLatitude
          + longitudeFromMidpoint * sine
          + latitudeFromMidpoint * cosine,
      ];
    }));
  }

  function getSingleOverlap(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
  ): OverlappingPathCuts {
    const overlaps = pathA.findOverlappedPaths(pathB);
    expect(overlaps).toHaveLength(1);
    const [overlap] = overlaps;
    expect(overlap).toBeDefined();
    if (overlap === undefined) {
      throw new Error("Expected the two paths to have one overlapping part.");
    }
    return overlap;
  }

  describe("paths with two coordinates", () => {
    describe("shared segments", () => {
      it.each([
        { orientation: "west to east", points: [[0, 0], [0.0001, 0]] },
        { orientation: "south to north", points: [[0, 0], [0, 0.0001]] },
        { orientation: "southwest to northeast", points: [[0, 0], [0.0001, 0.0001]] },
        { orientation: "northwest to southeast", points: [[0, 0.0001], [0.0001, 0]] },
      ] as Array<{ orientation: string; points: Array<[number, number]> }>) (
        "finds an identical segment oriented $orientation",
        ({ points }) => {
          const pathA = createPath(points);
          const pathB = createPath(points);
          const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

          assertCut(cutsA.start(), pathA).toBeExactlyAtIndex(0);
          assertCut(cutsA.end(), pathA).toBeExactlyAtIndex(1);
          assertCut(cutsB.start(), pathB).toBeExactlyAtIndex(0);
          assertCut(cutsB.end(), pathB).toBeExactlyAtIndex(1);
          assertCut(cutsA.start(), pathA).toHaveEqualCoord(pathA.first());
          assertCut(cutsA.end(), pathA).toHaveEqualCoord(pathA.last());
        },
      );

      it("finds a contained segment and maps each border to its path position", () => {
        const pathA = createPath([
          [0.001, 0],
          [0.002, 0],
        ]);
        const pathB = createPath([
          [0, 0],
          [0.003, 0],
        ]);
        const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

        assertCut(cutsA.start(), pathA).toBeExactlyAtIndex(0);
        assertCut(cutsA.end(), pathA).toBeExactlyAtIndex(1);
        assertCut(cutsB.start(), pathB).toBeBetweenIndices(0, 1);
        assertCut(cutsB.end(), pathB).toBeBetweenIndices(0, 1);
        assertCut(cutsA.start(), pathA).toHaveEqualCoord(cutsB.start());
        assertCut(cutsA.end(), pathA).toHaveEqualCoord(cutsB.end());
      });

      it("finds a partial overlap whose boundaries are vertices of opposite paths", () => {
        const pathA = createPath([
          [0, 0],
          [0.003, 0],
        ]);
        const pathB = createPath([
          [0.001, 0],
          [0.004, 0],
        ]);
        const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

        assertCut(cutsA.start(), pathA).toBeBetweenIndices(0, 1);
        assertCut(cutsA.end(), pathA).toBeExactlyAtIndex(1);
        assertCut(cutsB.start(), pathB).toBeExactlyAtIndex(0);
        assertCut(cutsB.end(), pathB).toBeBetweenIndices(0, 1);
        assertCut(cutsA.start(), pathA).toHaveEqualCoord(pathB.first());
        assertCut(cutsB.start(), pathB).toHaveEqualCoord(pathB.first());
        assertCut(cutsA.end(), pathA).toHaveEqualCoord(pathA.last());
        assertCut(cutsB.end(), pathB).toHaveEqualCoord(pathA.last());
      });
    });

    describe("point contacts and crossings", () => {
      it("does not count a degenerate box point as an overlap", () => {
        const pathA = createPath([[0, 0], [0.001, 0.001]]);
        const pathB = createPath([[0.001, 0.001], [0.002, 0.002]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("returns no cuts when the paths' boxes touch at a corner that one path misses", () => {
        const pathA = createPath([[0, 0], [0.001, 0.001]]);
        const pathB = createPath([[0.001, 0.002], [0.002, 0.001]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("does not count an endpoint-to-endpoint contact as an overlap", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.001, 0], [0.002, 0]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("orders each overlap according to its path when paths run in opposite directions", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.001, 0], [0, 0]]);
        const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

        assertCut(cutsA.start(), pathA).toHaveEqualCoord(pathA.first());
        assertCut(cutsA.end(), pathA).toHaveEqualCoord(pathA.last());
        assertCut(cutsB.start(), pathB).toHaveEqualCoord(pathB.first());
        assertCut(cutsB.end(), pathB).toHaveEqualCoord(pathB.last());
      });

      it.each([
        {
          name: "the first path endpoint lies inside the second segment",
          first: [[0, 0.00005], [0.0001, 0.0001]],
          second: [[0, 0], [0.0002, 0.0002]],
        },
        {
          name: "the second path endpoint lies inside the first segment",
          first: [[0, 0], [0.0002, 0.0002]],
          second: [[0, 0.00005], [0.0001, 0.0001]],
        },
      ] as Array<{
        name: string;
        first: Array<[number, number]>;
        second: Array<[number, number]>;
      }>) (
        "does not count an endpoint-to-segment crossing above angle tolerance as overlap when $name",
        ({ first, second }) => {
          expect(
            createPath(first).findOverlappedPaths(createPath(second)),
          ).toEqual([]);
        },
      );

      it("does not count an interior crossing above angle tolerance as overlap", () => {
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const pathB = createPath([[0, 0.005], [0.02, 0.015]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });
    });

    describe("no overlap", () => {
      it("returns no cuts when the segment bounding areas are disjoint", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.002, 0], [0.003, 0]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("returns no cuts when bounding areas overlap but parallel segments do not", () => {
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const pathB = createPath([[0, 0.001], [0.02, 0.021]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("does not treat paths touching only at their shared start at 90 degrees as an overlap", () => {
        const eastPath = createPath([[0, 0], [0.001, 0]]);
        const northPath = createPath([[0, 0], [0, 0.001]]);

        expect(eastPath.findOverlappedPaths(northPath)).toEqual([]);
      });
    });

    describe("coordinate tolerance and angle tolerance", () => {
      const oneMeterAtEquator = 180 / (Math.PI * EARTH_RADIUS_METERS);

      it("finds overlap between a horizontal step and a shallow diagonal step", () => {
        const horizontalPath = createPath([[0, 0], [0.001, 0]]);
        const shallowDiagonalPath = createPath([
          [0, 0],
          [0.001, oneMeterAtEquator / 2],
        ]);
        const [cutsA, cutsB] = getSingleOverlap(
          horizontalPath,
          shallowDiagonalPath,
        );

        expect(cutsA.start().coord().isEqual(cutsA.end().coord())).toBe(false);
        expect(cutsB.start().coord().isEqual(cutsB.end().coord())).toBe(false);
      });

      it("does not treat endpoint gaps below tolerance as overlaps", () => {
        const pathA = createPath([[-0.001, 0], [0, 0]]);
        const pathB = createPath([[oneMeterAtEquator / 2, 0], [0.001, 0]]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("does not treat an endpoint gap at or above tolerance as contact", () => {
        const pathA = createPath([[-0.001, 0], [0, 0]]);
        const atTolerance = createPath([
          [oneMeterAtEquator, 0],
          [0.001, 0],
        ]);
        const aboveTolerance = createPath([
          [oneMeterAtEquator * 1.5, 0],
          [0.001, 0],
        ]);

        expect(pathA.findOverlappedPaths(atTolerance)).toEqual([]);
        expect(pathA.findOverlappedPaths(aboveTolerance)).toEqual([]);
      });

      it("finds nearby parallel segments within distance and angle tolerances", () => {
        const pathA = createPath([[-0.01, 0], [0.01, 0]]);
        const pathB = createPath([
          [-0.01, oneMeterAtEquator / 2],
          [0.01, oneMeterAtEquator / 2],
        ]);
        const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

        expect(cutsA.start().coord()).toBe(pathA.first());
        expect(cutsA.end().coord()).toBe(pathA.last());
        expect(cutsB.start().coord()).toBe(pathB.first());
        expect(cutsB.end().coord()).toBe(pathB.last());
        assertCut(cutsA.start(), pathA).toHaveEqualCoord(cutsB.start());
        assertCut(cutsA.end(), pathA).toHaveEqualCoord(cutsB.end());
        expect(cutsA.start().coord().isEqual(cutsA.end().coord())).toBe(false);
        expect(cutsB.start().coord().isEqual(cutsB.end().coord())).toBe(false);
      });

      it("finds a short overlap for a shallow crossing within angle tolerance", () => {
        const MIN_OVERLAP_LENGTH_IN_METERS = 17.9;
        const MAX_OVERLAP_LENGTH_IN_METERS = 18.1;
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const pathB = createPath([[0, 0.002], [0.02, 0.018]]);
        const [cutsA, cutsB] = getSingleOverlap(pathA, pathB);

        const overlapLengthA = cutsA.start().coord().distance(cutsA.end().coord());
        const overlapLengthB = cutsB.start().coord().distance(cutsB.end().coord());
        expect(overlapLengthA).toBeGreaterThan(MIN_OVERLAP_LENGTH_IN_METERS);
        expect(overlapLengthA).toBeLessThan(MAX_OVERLAP_LENGTH_IN_METERS);
        expect(overlapLengthB).toBeGreaterThan(MIN_OVERLAP_LENGTH_IN_METERS);
        expect(overlapLengthB).toBeLessThan(MAX_OVERLAP_LENGTH_IN_METERS);
        expect(cutsA.start().coord().isEqual(cutsA.end().coord())).toBe(false);
        expect(cutsB.start().coord().isEqual(cutsB.end().coord())).toBe(false);
      });

      it("does not treat a crossing rotated beyond the 18-degree tolerance as an overlap", () => {
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const ANGLE_ABOVE_TOLERANCE_DEGREES = 0.5;
        const pathB = rotatePath(
          pathA,
          -(ANGLE_TOLERANCE_DEGREES + ANGLE_ABOVE_TOLERANCE_DEGREES),
        );

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });

      it("finds parallel segments outside the distance tolerance as disjoint", () => {
        const pathA = createPath([[-0.01, 0], [0.01, 0]]);
        const pathB = createPath([
          [-0.01, oneMeterAtEquator * 1.5],
          [0.01, oneMeterAtEquator * 1.5],
        ]);

        expect(pathA.findOverlappedPaths(pathB)).toEqual([]);
      });
    });
  });

  it("returns cuts when two two-point collinear paths overlap on a segment", () => {
    const path1 = createPath([
      [0, 0],
      [2, 0],
    ]);
    const path2 = createPath([
      [1, 0],
      [3, 0],
    ]);

    const result = path1.findOverlappedPaths(path2);

    expect(result).toHaveLength(1);
    const [[cuts1, cuts2]] = result;

    assertCut(cuts1.start(), path1).toBeBetweenIndices(0, 1);
    assertCut(cuts1.start(), path1).toHaveEqualCoord(coordinateFactory.create(1, 0));
    assertCut(cuts1.end(), path1).toBeExactlyAtIndex(1);
    assertCut(cuts1.end(), path1).toHaveEqualCoord(coordinateFactory.create(2, 0));

    assertCut(cuts2.start(), path2).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path2).toHaveEqualCoord(coordinateFactory.create(1, 0));
    assertCut(cuts2.end(), path2).toBeBetweenIndices(0, 1);
    assertCut(cuts2.end(), path2).toHaveEqualCoord(coordinateFactory.create(2, 0));
  });

  it("does not treat multi-segment paths touching only at their shared start at 90 degrees as overlapping", () => {
    const eastPath = createPath([
      [0, 0],
      [2, 0],
      [4, 0],
    ]);
    const northPath = createPath([
      [0, 0],
      [0, 2],
      [0, 4],
    ]);

    expect(eastPath.findOverlappedPaths(northPath)).toEqual([]);
  });

  it("returns cuts spanning the entire path when both paths are identical", () => {
    const path = createPath([
      [0, 0],
      [2, 2],
      [4, 4],
    ]);

    const [[cuts1, cuts2]] = path.findOverlappedPaths(path);

    assertCut(cuts1.start(), path).toBeExactlyAtIndex(0);
    assertCut(cuts1.start(), path).toHaveEqualCoord(path.first());
    assertCut(cuts1.end(), path).toBeExactlyAtIndex(2);
    assertCut(cuts1.end(), path).toHaveEqualCoord(path.last());

    assertCut(cuts2.start(), path).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path).toHaveEqualCoord(path.first());
    assertCut(cuts2.end(), path).toBeExactlyAtIndex(2);
    assertCut(cuts2.end(), path).toHaveEqualCoord(path.last());
  });

  it("returns an empty array when path bounding areas do not overlap", () => {
    const path1 = createPath([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    const path2 = createPath([
      [5, 5],
      [6, 6],
      [7, 7],
    ]);

    expect(path1.findOverlappedPaths(path2)).toEqual([]);
  });

  it("returns cuts for both paths when they share an overlapping segment", () => {
    const path1 = createPath([
      [0, 0],
      [2, 2],
      [4, 4],
      [6, 6],
    ]);
    const path2 = createPath([
      [2, 2],
      [4, 4],
      [6, 6],
      [8, 8],
    ]);

    const result = path1.findOverlappedPaths(path2);

    expect(result).toHaveLength(1);
    const [[cuts1, cuts2]] = result;

    assertCut(cuts1.start(), path1).toBeExactlyAtIndex(1);
    assertCut(cuts1.start(), path1).toHaveEqualCoord(coordinateFactory.create(2, 2));
    assertCut(cuts1.end(), path1).toBeExactlyAtIndex(3);
    assertCut(cuts1.end(), path1).toHaveEqualCoord(coordinateFactory.create(6, 6));

    assertCut(cuts2.start(), path2).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path2).toHaveEqualCoord(coordinateFactory.create(2, 2));
    assertCut(cuts2.end(), path2).toBeExactlyAtIndex(2);
    assertCut(cuts2.end(), path2).toHaveEqualCoord(coordinateFactory.create(6, 6));
  });

  it("walks across different vertex positions and stops when one path ends", () => {
    const path1 = createPath([
      [0, 0],
      [4, 0],
      [6, 0],
    ]);
    const path2 = createPath([
      [0, 0],
      [2, 0],
      [4, 0],
      [8, 0],
    ]);

    const [[cuts1, cuts2]] = path1.findOverlappedPaths(path2);

    assertCut(cuts1.start(), path1).toBeExactlyAtIndex(0);
    assertCut(cuts1.end(), path1).toBeExactlyAtIndex(2);
    assertCut(cuts1.end(), path1).toHaveEqualCoord(coordinateFactory.create(6, 0));
    assertCut(cuts2.start(), path2).toBeExactlyAtIndex(0);
    assertCut(cuts2.end(), path2).toBeBetweenIndices(2, 3);
    assertCut(cuts2.end(), path2).toHaveEqualCoord(coordinateFactory.create(6, 0));
  });

  it("returns both shared stretches when paths separate and overlap again", () => {
    const pathA = createPath([
      [0, 0],
      [0.001, 0.001],
      [0.002, 0.002],
      [0.003, 0.003],
      [0.004, 0.004],
      [0.005, 0.005],
      [0.006, 0.006],
    ]);
    const pathB = createPath([
      [0.0005, 0],
      [0.001, 0.001],
      [0.002, 0.002],
      [0.0025, 0.003],
      [0.003, 0.004],
      [0.004, 0.0045],
      [0.005, 0.005],
      [0.0055, 0.0055],
      [0.006, 0.006],
    ]);

    const overlaps = pathA.findOverlappedPaths(pathB);

    expect(overlaps).toHaveLength(2);
    const [[firstA, firstB], [secondA, secondB]] = overlaps;

    assertCut(firstA.start(), pathA).toBeExactlyAtIndex(1);
    assertCut(firstA.start(), pathA).toHaveEqualCoord(coordinateFactory.create(0.001, 0.001));
    assertCut(firstA.end(), pathA).toBeExactlyAtIndex(2);
    assertCut(firstA.end(), pathA).toHaveEqualCoord(coordinateFactory.create(0.002, 0.002));
    assertCut(firstB.start(), pathB).toBeExactlyAtIndex(1);
    assertCut(firstB.end(), pathB).toBeExactlyAtIndex(2);

    assertCut(secondA.start(), pathA).toBeExactlyAtIndex(5);
    assertCut(secondA.start(), pathA).toHaveEqualCoord(coordinateFactory.create(0.005, 0.005));
    assertCut(secondA.end(), pathA).toBeExactlyAtIndex(6);
    assertCut(secondA.end(), pathA).toHaveEqualCoord(coordinateFactory.create(0.006, 0.006));
    assertCut(secondB.start(), pathB).toBeExactlyAtIndex(6);
    assertCut(secondB.end(), pathB).toBeExactlyAtIndex(8);
    assertCut(secondB.start(), pathB).toHaveEqualCoord(secondA.start());
    assertCut(secondB.end(), pathB).toHaveEqualCoord(secondA.end());

    const reversedOverlaps = pathB.findOverlappedPaths(pathA);
    expect(reversedOverlaps).toHaveLength(2);
    const [[reversedFirstB, reversedFirstA], [reversedSecondB, reversedSecondA]] = reversedOverlaps;
    assertCut(reversedFirstA.start(), pathA).toHaveEqualCoord(firstA.start());
    assertCut(reversedFirstA.end(), pathA).toHaveEqualCoord(firstA.end());
    assertCut(reversedFirstB.start(), pathB).toHaveEqualCoord(firstB.start());
    assertCut(reversedFirstB.end(), pathB).toHaveEqualCoord(firstB.end());
    assertCut(reversedSecondA.start(), pathA).toHaveEqualCoord(secondA.start());
    assertCut(reversedSecondA.end(), pathA).toHaveEqualCoord(secondA.end());
    assertCut(reversedSecondB.start(), pathB).toHaveEqualCoord(secondB.start());
    assertCut(reversedSecondB.end(), pathB).toHaveEqualCoord(secondB.end());
  });

  it("does not report a transverse interior point crossing as an overlap", () => {
    const path1 = createPath([
      [0, 0],
      [4, 4],
    ]);
    const path2 = createPath([
      [0, 2],
      [4, 3],
    ]);

    expect(path1.findOverlappedPaths(path2)).toEqual([]);
  });

  it("returns no overlap for parallel non-collinear paths with overlapping bounding areas", () => {
    const path1 = createPath([
      [0, 0],
      [2, 2],
      [4, 4],
    ]);
    const path2 = createPath([
      [1, 0],
      [3, 2],
      [5, 4],
    ]);

    expect(path1.findOverlappedPaths(path2)).toEqual([]);
  });

  it("returns no overlap when paths separate and only meet at isolated points", () => {
    const path1 = createPath([
      [0, 0],
      [2, 2],
      [4, 4],
      [6, 6],
      [7, 8],
      [8, 10],
      [9, 12],
      [10, 14],
    ]);
    const path2 = createPath([
      [1, 0],
      [2, 2],
      [3, 4],
      [4, 6],
      [6, 8],
      [8, 10],
      [10, 12],
    ]);

    expect(path1.findOverlappedPaths(path2)).toEqual([]);
  });

  describe("start cut", () => {
    it("returns no cuts when the paths are too far apart to overlap within tolerance", () => {
      const path = createPath([[0, 0], [0.001, 0]]);
      const other = createPath([[0.01, 0], [0.011, 0]]);

      expect(path.findOverlappedPaths(other)).toEqual([]);
    });

    it("starts at the first vertex when the path starts inside the overlapping region", () => {
      const path = createPath([[0, 0], [0.001, 0], [0.002, 0]]);
      const other = createPath([[0, 0], [0.001, 0], [0.002, 0]]);

      const [cutsA, cutsB] = getSingleOverlap(path, other);

      assertCut(cutsA.start(), path).toBeExactlyAtIndex(0);
      assertCut(cutsB.start(), other).toBeExactlyAtIndex(0);
    });

    it("starts at the entry cut when the path starts outside the overlapping region", () => {
      const path = createPath([[0, 0], [0.001, 0], [0.002, 0]]);
      const other = createPath([[0.0005, 0], [0.0015, 0]]);

      const [cutsA] = getSingleOverlap(path, other);

      assertCut(cutsA.start(), path).toBeBetweenIndices(0, 1);
    });

    it("returns no cuts when the overlapping region does not touch the path", () => {
      const path = createPath([[0, 0], [3, 3]]);
      const other = createPath([[2, 0], [3, 1]]);

      expect(path.findOverlappedPaths(other)).toEqual([]);
    });
  });
});
