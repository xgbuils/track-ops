import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import type { SegmentFactory } from "../coordinate/SegmentFactory.ts";
import type { ToleranceAreaFactory } from "../area/ToleranceAreaFactory.ts";
import type { Area } from "../area/Area.ts";
import type { BoundaryCut, InnerPathCuts, MonotonicPath } from "./MonotonicPath.ts";

interface SegmentCursor {
  start: Coordinate;
  end: Coordinate;
  beforeIndex: number;
  afterIndex: number;
  isTerminal: boolean;
}

export type OverlappingPathCuts = [InnerPathCuts, InnerPathCuts];

export class OverlappedPathFinder {
  #segmentFactory: SegmentFactory;
  #coordinateFactory: CoordinateFactory;
  #toleranceAreaFactory: ToleranceAreaFactory;

  constructor(
    segmentFactory: SegmentFactory,
    coordinateFactory: CoordinateFactory,
    toleranceAreaFactory: ToleranceAreaFactory,
  ) {
    this.#segmentFactory = segmentFactory;
    this.#coordinateFactory = coordinateFactory;
    this.#toleranceAreaFactory = toleranceAreaFactory;
  }

  #cursorAtCut(path: MonotonicPath, cut: BoundaryCut): SegmentCursor {
    if (cut.beforeIndex !== undefined && cut.afterIndex !== undefined) {
      return {
        start: cut.coord,
        end: path.get(cut.afterIndex),
        beforeIndex: cut.beforeIndex,
        afterIndex: cut.afterIndex,
        isTerminal: false,
      };
    }

    const index = cut.atIndex;
    if (index === undefined) {
      throw new RangeError("A path cut must identify a path index or segment.");
    }
    if (index === path.length - 1) {
      const beforeIndex = index - 1;
      return {
        start: path.get(beforeIndex),
        end: path.get(index),
        beforeIndex,
        afterIndex: index,
        isTerminal: false,
      };
    }

    return {
      start: path.get(index),
      end: path.get(index + 1),
      beforeIndex: index,
      afterIndex: index + 1,
      isTerminal: false,
    };
  }

  #expandArea(area: Area): Area {
    const { north, south, east, west } = area.toPrimitive();
    return this.#toleranceAreaFactory.create(
      this.#coordinateFactory.create(west, south),
      this.#coordinateFactory.create(east, north),
    );
  }

  #advanceCursor(path: MonotonicPath, cursor: SegmentCursor): SegmentCursor | null {
    if (cursor.isTerminal || cursor.afterIndex === path.length - 1) {
      return null;
    }

    const beforeIndex = cursor.afterIndex;
    const afterIndex = beforeIndex + 1;
    return {
      start: path.get(beforeIndex),
      end: path.get(afterIndex),
      beforeIndex,
      afterIndex,
      isTerminal: false,
    };
  }

  #cutAtCoordinate(
    path: MonotonicPath,
    cursor: SegmentCursor,
    coordinate: { longitude: number; latitude: number },
  ): BoundaryCut {
    if (cursor.isTerminal) {
      return { atIndex: cursor.beforeIndex, coord: cursor.start };
    }

    const coord = this.#coordinateFactory.create(
      coordinate.longitude,
      coordinate.latitude,
    );
    const before = path.get(cursor.beforeIndex);
    const after = path.get(cursor.afterIndex);
    const beforeIsNear = before.isEqual(coord);
    const afterIsNear = after.isEqual(coord);

    if (beforeIsNear || afterIsNear) {
      const snapToAfter = afterIsNear && (
        !beforeIsNear || after.distance(coord) < before.distance(coord)
      );
      const index = snapToAfter ? cursor.afterIndex : cursor.beforeIndex;
      return { atIndex: index, coord: path.get(index) };
    }

    return {
      beforeIndex: cursor.beforeIndex,
      afterIndex: cursor.afterIndex,
      coord,
    };
  }

  #compareProgress(
    path: MonotonicPath,
    first: Coordinate,
    second: Coordinate,
  ): number {
    if (first.isEqual(second)) return 0;

    const pathStart = path.first().toPrimitive();
    const pathEnd = path.last().toPrimitive();
    const firstPosition = first.toPrimitive();
    const secondPosition = second.toPrimitive();
    const longitudeDirection = Math.sign(
      pathEnd.longitude - pathStart.longitude,
    );
    const latitudeDirection = Math.sign(
      pathEnd.latitude - pathStart.latitude,
    );
    const longitudeProgress =
      (firstPosition.longitude - secondPosition.longitude) * longitudeDirection;
    if (longitudeProgress !== 0) return Math.sign(longitudeProgress);

    const latitudeProgress =
      (firstPosition.latitude - secondPosition.latitude) * latitudeDirection;
    return Math.sign(latitudeProgress);
  }

  #appendOverlap(
    overlaps: Array<OverlappingPathCuts>,
    cutsA: InnerPathCuts,
    cutsB: InnerPathCuts,
  ): void {
    const lastIndex = overlaps.length - 1;
    const previous = overlaps[lastIndex];
    if (
      previous !== undefined
      && previous[0].end.coord.isEqual(cutsA.start.coord)
      && previous[1].end.coord.isEqual(cutsB.start.coord)
    ) {
      overlaps[lastIndex] = [
        { start: previous[0].start, end: cutsA.end },
        { start: previous[1].start, end: cutsB.end },
      ];
      return;
    }

    overlaps.push([cutsA, cutsB]);
  }

  findOverlappingPathCuts(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
  ): Array<OverlappingPathCuts> {
    const pathAreaA = pathA.getArea();
    const pathAreaB = pathB.getArea();
    const candidateAreaA = pathAreaA.getOverlap(this.#expandArea(pathAreaB));
    const candidateAreaB = pathAreaB.getOverlap(this.#expandArea(pathAreaA));
    if (candidateAreaA === null || candidateAreaB === null) return [];

    const pathCutsA = pathA.findPathCuts(candidateAreaA);
    const pathCutsB = pathB.findPathCuts(candidateAreaB);
    const startCutA = pathCutsA?.start ?? {
      atIndex: 0,
      coord: pathA.first(),
    };
    const startCutB = pathCutsB?.start ?? {
      atIndex: 0,
      coord: pathB.first(),
    };

    let cursorA: SegmentCursor | null = this.#cursorAtCut(pathA, startCutA);
    let cursorB: SegmentCursor | null = this.#cursorAtCut(pathB, startCutB);
    const overlappingPathCuts: Array<OverlappingPathCuts> = [];

    while (cursorA !== null && cursorB !== null) {
      const segmentA = this.#segmentFactory.create(cursorA.start, cursorA.end);
      const segmentB = this.#segmentFactory.create(cursorB.start, cursorB.end);
      const intersection = segmentA.intersection(segmentB);

      if (
        intersection !== null
        && (
          !intersection.isDegenerated()
          || segmentA.isDegenerated()
          || segmentB.isDegenerated()
          || segmentA.isWithinAngleTolerance(segmentB)
        )
      ) {
        const [start, end] = intersection.toPrimitive();
        let cutsA: InnerPathCuts = {
          start: this.#cutAtCoordinate(pathA, cursorA, start),
          end: this.#cutAtCoordinate(pathA, cursorA, end),
        };
        let cutsB: InnerPathCuts = {
          start: this.#cutAtCoordinate(pathB, cursorB, start),
          end: this.#cutAtCoordinate(pathB, cursorB, end),
        };
        if (this.#compareProgress(pathA, cutsA.start.coord, cutsA.end.coord) > 0) {
          cutsA = { start: cutsA.end, end: cutsA.start };
        }
        if (this.#compareProgress(pathB, cutsB.start.coord, cutsB.end.coord) > 0) {
          cutsB = { start: cutsB.end, end: cutsB.start };
        }
        this.#appendOverlap(overlappingPathCuts, cutsA, cutsB);
      }

      const progressOrder = this.#compareProgress(pathA, cursorA.end, cursorB.end);
      if (progressOrder <= 0) cursorA = this.#advanceCursor(pathA, cursorA);
      if (progressOrder >= 0) cursorB = this.#advanceCursor(pathB, cursorB);
    }

    return overlappingPathCuts;
  }
}
