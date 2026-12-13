import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import { ToleranceAreaFactory } from "../../area/ToleranceAreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { MonotonicPathBuilder } from "../MonotonicPathBuilder.ts";
import { MonotonicPathCursorFactory } from "../MonotonicPathCursorFactory.ts";
import {
  OverlappedPathFinder,
  type OverlappingPathCuts,
} from "../OverlappedPathFinder.ts";
import { assertCut } from "./assertCut.ts";

describe("OverlappedPathFinder", () => {
  const EARTH_RADIUS_METERS = 6_371_000;
  const TOLERANCE_METERS = 1;
  const ANGLE_TOLERANCE_DEGREES = 18;
  const coordinateFactory = new CoordinateFactory(
    EARTH_RADIUS_METERS,
    TOLERANCE_METERS,
    ANGLE_TOLERANCE_DEGREES,
  );
  const areaFactory = new AreaFactory(coordinateFactory);
  const toleranceAreaFactory = new ToleranceAreaFactory(coordinateFactory);
  const segmentFactory = new SegmentFactory(
    EARTH_RADIUS_METERS,
    TOLERANCE_METERS,
    ANGLE_TOLERANCE_DEGREES,
  );
  const listFactory = new ListFactory<Coordinate>();
  const finder = new OverlappedPathFinder(
    new MonotonicPathCursorFactory(segmentFactory),
    coordinateFactory,
    toleranceAreaFactory,
  );

  function createPath(points: Array<[number, number]>): MonotonicPath {
    const monotonicPathBuilder = new MonotonicPathBuilder(
      coordinateFactory.create(points[0][0], points[0][1]),
      coordinateFactory.create(points[1][0], points[1][1]),
      listFactory,
      areaFactory,
      segmentFactory,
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
    const overlaps = finder.findOverlappingPathCuts(pathA, pathB);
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

          assertCut(cutsA.start(), pathA, segmentFactory).toBeExactlyAtIndex(0);
          assertCut(cutsA.end(), pathA, segmentFactory).toBeExactlyAtIndex(1);
          assertCut(cutsB.start(), pathB, segmentFactory).toBeExactlyAtIndex(0);
          assertCut(cutsB.end(), pathB, segmentFactory).toBeExactlyAtIndex(1);
          assertCut(cutsA.start(), pathA, segmentFactory).toHaveEqualCoord(pathA.first());
          assertCut(cutsA.end(), pathA, segmentFactory).toHaveEqualCoord(pathA.last());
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

        assertCut(cutsA.start(), pathA, segmentFactory).toBeExactlyAtIndex(0);
        assertCut(cutsA.end(), pathA, segmentFactory).toBeExactlyAtIndex(1);
        assertCut(cutsB.start(), pathB, segmentFactory).toBeBetweenIndices(0, 1);
        assertCut(cutsB.end(), pathB, segmentFactory).toBeBetweenIndices(0, 1);
        assertCut(cutsA.start(), pathA, segmentFactory).toHaveEqualCoord(cutsB.start());
        assertCut(cutsA.end(), pathA, segmentFactory).toHaveEqualCoord(cutsB.end());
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

        assertCut(cutsA.start(), pathA, segmentFactory).toBeBetweenIndices(0, 1);
        assertCut(cutsA.end(), pathA, segmentFactory).toBeExactlyAtIndex(1);
        assertCut(cutsB.start(), pathB, segmentFactory).toBeExactlyAtIndex(0);
        assertCut(cutsB.end(), pathB, segmentFactory).toBeBetweenIndices(0, 1);
        assertCut(cutsA.start(), pathA, segmentFactory).toHaveEqualCoord(pathB.first());
        assertCut(cutsB.start(), pathB, segmentFactory).toHaveEqualCoord(pathB.first());
        assertCut(cutsA.end(), pathA, segmentFactory).toHaveEqualCoord(pathA.last());
        assertCut(cutsB.end(), pathB, segmentFactory).toHaveEqualCoord(pathA.last());
      });
    });

    describe("point contacts and crossings", () => {
      it("does not count a degenerate box point as an overlap", () => {
        const pathA = createPath([[0, 0], [0.001, 0.001]]);
        const pathB = createPath([[0.001, 0.001], [0.002, 0.002]]);
        const boxOverlap = pathA.getArea().getOverlap(pathB.getArea());

        expect(boxOverlap?.toPrimitive()).toEqual({
          north: 0.001,
          south: 0.001,
          east: 0.001,
          west: 0.001,
        });

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("returns no cuts when the paths' boxes touch at a corner that one path misses", () => {
        const pathA = createPath([[0, 0], [0.001, 0.001]]);
        const pathB = createPath([[0.001, 0.002], [0.002, 0.001]]);
        const boxOverlap = pathA.getArea().getOverlap(pathB.getArea());

        expect(boxOverlap?.toPrimitive()).toEqual({
          north: 0.001,
          south: 0.001,
          east: 0.001,
          west: 0.001,
        });
        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("does not count an endpoint-to-endpoint contact as an overlap", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.001, 0], [0.002, 0]]);

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("orders each overlap according to its path when paths run in opposite directions", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.001, 0], [0, 0]]);
        const normalizedA = pathA.normalize();
        const normalizedB = pathB.normalize();
        const [cutsA, cutsB] = getSingleOverlap(normalizedA, normalizedB);

        assertCut(cutsA.start(), pathA, segmentFactory).toHaveEqualCoord(normalizedA.first());
        assertCut(cutsA.end(), pathA, segmentFactory).toHaveEqualCoord(normalizedA.last());
        assertCut(cutsB.start(), pathB, segmentFactory).toHaveEqualCoord(normalizedB.first());
        assertCut(cutsB.end(), pathB, segmentFactory).toHaveEqualCoord(normalizedB.last());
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
            finder.findOverlappingPathCuts(createPath(first), createPath(second)),
          ).toEqual([]);
        },
      );

      it("does not count an interior crossing above angle tolerance as overlap", () => {
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const pathB = createPath([[0, 0.005], [0.02, 0.015]]);

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });
    });

    describe("no overlap", () => {
      it("returns no cuts when the segment bounding areas are disjoint", () => {
        const pathA = createPath([[0, 0], [0.001, 0]]);
        const pathB = createPath([[0.002, 0], [0.003, 0]]);

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("returns no cuts when bounding areas overlap but parallel segments do not", () => {
        const pathA = createPath([[0, 0], [0.02, 0.02]]);
        const pathB = createPath([[0, 0.001], [0.02, 0.021]]);

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("does not treat paths touching only at their shared start at 90 degrees as an overlap", () => {
        const eastPath = createPath([[0, 0], [0.001, 0]]);
        const northPath = createPath([[0, 0], [0, 0.001]]);

        expect(finder.findOverlappingPathCuts(eastPath, northPath)).toEqual([]);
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

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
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

        expect(finder.findOverlappingPathCuts(pathA, atTolerance)).toEqual([]);
        expect(finder.findOverlappingPathCuts(pathA, aboveTolerance)).toEqual([]);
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
        assertCut(cutsA.start(), pathA, segmentFactory).toHaveEqualCoord(cutsB.start());
        assertCut(cutsA.end(), pathA, segmentFactory).toHaveEqualCoord(cutsB.end());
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

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
      });

      it("finds parallel segments outside the distance tolerance as disjoint", () => {
        const pathA = createPath([[-0.01, 0], [0.01, 0]]);
        const pathB = createPath([
          [-0.01, oneMeterAtEquator * 1.5],
          [0.01, oneMeterAtEquator * 1.5],
        ]);

        expect(finder.findOverlappingPathCuts(pathA, pathB)).toEqual([]);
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

    const result = finder.findOverlappingPathCuts(path1, path2);

    expect(result).toHaveLength(1);
    const [[cuts1, cuts2]] = result;

    assertCut(cuts1.start(), path1, segmentFactory).toBeBetweenIndices(0, 1);
    assertCut(cuts1.start(), path1, segmentFactory).toHaveEqualCoord(coordinateFactory.create(1, 0));
    assertCut(cuts1.end(), path1, segmentFactory).toBeExactlyAtIndex(1);
    assertCut(cuts1.end(), path1, segmentFactory).toHaveEqualCoord(coordinateFactory.create(2, 0));

    assertCut(cuts2.start(), path2, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path2, segmentFactory).toHaveEqualCoord(coordinateFactory.create(1, 0));
    assertCut(cuts2.end(), path2, segmentFactory).toBeBetweenIndices(0, 1);
    assertCut(cuts2.end(), path2, segmentFactory).toHaveEqualCoord(coordinateFactory.create(2, 0));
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

    expect(finder.findOverlappingPathCuts(eastPath, northPath)).toEqual([]);
  });

  it("returns cuts spanning the entire path when both paths are identical", () => {
    const path = createPath([
      [0, 0],
      [2, 2],
      [4, 4],
    ]);

    const [[cuts1, cuts2]] = finder.findOverlappingPathCuts(path, path);

    assertCut(cuts1.start(), path, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts1.start(), path, segmentFactory).toHaveEqualCoord(path.first());
    assertCut(cuts1.end(), path, segmentFactory).toBeExactlyAtIndex(2);
    assertCut(cuts1.end(), path, segmentFactory).toHaveEqualCoord(path.last());

    assertCut(cuts2.start(), path, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path, segmentFactory).toHaveEqualCoord(path.first());
    assertCut(cuts2.end(), path, segmentFactory).toBeExactlyAtIndex(2);
    assertCut(cuts2.end(), path, segmentFactory).toHaveEqualCoord(path.last());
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

    expect(finder.findOverlappingPathCuts(path1, path2)).toEqual([]);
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

    const result = finder.findOverlappingPathCuts(path1, path2);

    expect(result).toHaveLength(1);
    const [[cuts1, cuts2]] = result;

    assertCut(cuts1.start(), path1, segmentFactory).toBeExactlyAtIndex(1);
    assertCut(cuts1.start(), path1, segmentFactory).toHaveEqualCoord(coordinateFactory.create(2, 2));
    assertCut(cuts1.end(), path1, segmentFactory).toBeExactlyAtIndex(3);
    assertCut(cuts1.end(), path1, segmentFactory).toHaveEqualCoord(coordinateFactory.create(6, 6));

    assertCut(cuts2.start(), path2, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts2.start(), path2, segmentFactory).toHaveEqualCoord(coordinateFactory.create(2, 2));
    assertCut(cuts2.end(), path2, segmentFactory).toBeExactlyAtIndex(2);
    assertCut(cuts2.end(), path2, segmentFactory).toHaveEqualCoord(coordinateFactory.create(6, 6));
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

    const [[cuts1, cuts2]] = finder.findOverlappingPathCuts(path1, path2);

    assertCut(cuts1.start(), path1, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts1.end(), path1, segmentFactory).toBeExactlyAtIndex(2);
    assertCut(cuts1.end(), path1, segmentFactory).toHaveEqualCoord(coordinateFactory.create(6, 0));
    assertCut(cuts2.start(), path2, segmentFactory).toBeExactlyAtIndex(0);
    assertCut(cuts2.end(), path2, segmentFactory).toBeBetweenIndices(2, 3);
    assertCut(cuts2.end(), path2, segmentFactory).toHaveEqualCoord(coordinateFactory.create(6, 0));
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

    const overlaps = finder.findOverlappingPathCuts(pathA, pathB);

    expect(overlaps).toHaveLength(2);
    const [[firstA, firstB], [secondA, secondB]] = overlaps;

    assertCut(firstA.start(), pathA, segmentFactory).toBeExactlyAtIndex(1);
    assertCut(firstA.start(), pathA, segmentFactory).toHaveEqualCoord(coordinateFactory.create(0.001, 0.001));
    assertCut(firstA.end(), pathA, segmentFactory).toBeExactlyAtIndex(2);
    assertCut(firstA.end(), pathA, segmentFactory).toHaveEqualCoord(coordinateFactory.create(0.002, 0.002));
    assertCut(firstB.start(), pathB, segmentFactory).toBeExactlyAtIndex(1);
    assertCut(firstB.end(), pathB, segmentFactory).toBeExactlyAtIndex(2);

    assertCut(secondA.start(), pathA, segmentFactory).toBeExactlyAtIndex(5);
    assertCut(secondA.start(), pathA, segmentFactory).toHaveEqualCoord(coordinateFactory.create(0.005, 0.005));
    assertCut(secondA.end(), pathA, segmentFactory).toBeExactlyAtIndex(6);
    assertCut(secondA.end(), pathA, segmentFactory).toHaveEqualCoord(coordinateFactory.create(0.006, 0.006));
    assertCut(secondB.start(), pathB, segmentFactory).toBeExactlyAtIndex(6);
    assertCut(secondB.end(), pathB, segmentFactory).toBeExactlyAtIndex(8);
    assertCut(secondB.start(), pathB, segmentFactory).toHaveEqualCoord(secondA.start());
    assertCut(secondB.end(), pathB, segmentFactory).toHaveEqualCoord(secondA.end());

    const reversedOverlaps = finder.findOverlappingPathCuts(pathB, pathA);
    expect(reversedOverlaps).toHaveLength(2);
    const [[reversedFirstB, reversedFirstA], [reversedSecondB, reversedSecondA]] = reversedOverlaps;
    assertCut(reversedFirstA.start(), pathA, segmentFactory).toHaveEqualCoord(firstA.start());
    assertCut(reversedFirstA.end(), pathA, segmentFactory).toHaveEqualCoord(firstA.end());
    assertCut(reversedFirstB.start(), pathB, segmentFactory).toHaveEqualCoord(firstB.start());
    assertCut(reversedFirstB.end(), pathB, segmentFactory).toHaveEqualCoord(firstB.end());
    assertCut(reversedSecondA.start(), pathA, segmentFactory).toHaveEqualCoord(secondA.start());
    assertCut(reversedSecondA.end(), pathA, segmentFactory).toHaveEqualCoord(secondA.end());
    assertCut(reversedSecondB.start(), pathB, segmentFactory).toHaveEqualCoord(secondB.start());
    assertCut(reversedSecondB.end(), pathB, segmentFactory).toHaveEqualCoord(secondB.end());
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

    expect(finder.findOverlappingPathCuts(path1, path2)).toEqual([]);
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

    expect(finder.findOverlappingPathCuts(path1, path2)).toEqual([]);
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

    expect(finder.findOverlappingPathCuts(path1, path2)).toEqual([]);
  });
});
