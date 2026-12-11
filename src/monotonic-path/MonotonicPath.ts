import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateStep } from "../coordinate/CoordinateStep.ts";
import type { List } from "../list/List.ts";
import { ReversedList } from "../list/ReversedList.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { InnerPathCuts } from "./InnerPathCuts.ts";

export { BoundaryCut } from "./BoundaryCut.ts";
export { InnerPathCuts } from "./InnerPathCuts.ts";

type CutCandidate =
  | { kind: "insideVertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class MonotonicPath {
  #coords: List<Coordinate>;
  #step: CoordinateStep;
  #area: Area;
  #areaFactory: AreaFactory;

  constructor(
    coords: List<Coordinate>,
    step: CoordinateStep,
    area: Area,
    areaFactory: AreaFactory,
  ) {
    if (coords.length < 2) {
      throw new RangeError("A monotonic path must have at least two coordinates.");
    }
    this.#coords = coords;
    this.#step = step;
    this.#area = area;
    this.#areaFactory = areaFactory;
  }

  normalize(): MonotonicPath {
    if (this.#step.isNegative()) {
      return new MonotonicPath(
        new ReversedList(this.#coords),
        this.#step.toReversed(),
        this.#area,
        this.#areaFactory,
      );
    }
    return this;
  }

  first(): Coordinate {
    return this.#coords.first();
  }

  last(): Coordinate {
    return this.#coords.last();
  }

  get(index: number): Coordinate {
    return this.#coords.get(index);
  }

  get length(): number {
    return this.#coords.length;
  }

  #overlapsArea(area: Area, firstIndex: number, lastIndex: number): boolean {
    return this.#areaFactory.create(
      this.#coords.get(firstIndex),
      this.#coords.get(lastIndex),
    ).getOverlap(area) !== null;
  }

  #findCutCandidate(area: Area): CutCandidate | null {
    const lastIndex = this.#coords.length - 1;
    if (area.includes(this.#coords.get(0))) {
      return { kind: "insideVertex", index: 0 };
    }
    if (area.includes(this.#coords.get(lastIndex))) {
      return { kind: "insideVertex", index: lastIndex };
    }

    let firstIndex = 0;
    let finalIndex = lastIndex;
    while (finalIndex - firstIndex > 1) {
      const middleIndex = Math.floor((firstIndex + finalIndex) / 2);
      const middleCoord = this.#coords.get(middleIndex);
      if (area.includes(middleCoord)) {
        return { kind: "insideVertex", index: middleIndex };
      }

      const leftOverlaps = this.#overlapsArea(area, firstIndex, middleIndex);
      const rightOverlaps = this.#overlapsArea(area, middleIndex, finalIndex);
      if (leftOverlaps && rightOverlaps) {
        return { kind: "insideVertex", index: middleIndex };
      }
      if (leftOverlaps) {
        finalIndex = middleIndex;
      } else if (rightOverlaps) {
        firstIndex = middleIndex;
      } else {
        return null;
      }
    }

    return { kind: "segment", beforeIndex: firstIndex, afterIndex: finalIndex };
  }

  #findBoundaryIndices(
    area: Area,
    insideIndex: number,
    outsideIndex: number,
  ): { insideIndex: number; outsideIndex: number } {
    while (Math.abs(insideIndex - outsideIndex) > 1) {
      const middleIndex = Math.floor((insideIndex + outsideIndex) / 2);
      if (area.includes(this.#coords.get(middleIndex))) {
        insideIndex = middleIndex;
      } else {
        outsideIndex = middleIndex;
      }
    }
    return { insideIndex, outsideIndex };
  }

  #cutAtCoordinate(
    beforeIndex: number,
    afterIndex: number,
    coord: Coordinate,
  ): BoundaryCut {
    const beforeCoord = this.#coords.get(beforeIndex);
    const afterCoord = this.#coords.get(afterIndex);
    const beforeIsNear = beforeCoord.isEqual(coord);
    const afterIsNear = afterCoord.isEqual(coord);
    if (beforeIsNear || afterIsNear) {
      const snapToAfter = afterIsNear && (
        !beforeIsNear
        || afterCoord.distance(coord) < beforeCoord.distance(coord)
      );
      const index = snapToAfter ? afterIndex : beforeIndex;
      return BoundaryCut.atIndex(index, this.#coords.get(index));
    }

    return BoundaryCut.between(beforeIndex, afterIndex, coord);
  }

  #cutsOnSegment(
    area: Area,
    beforeIndex: number,
    afterIndex: number,
  ): InnerPathCuts | null {
    const clipped = area.clipSegment(
      this.#coords.get(beforeIndex),
      this.#coords.get(afterIndex),
    );
    if (clipped === null) return null;

    return new InnerPathCuts(
      this.#cutAtCoordinate(beforeIndex, afterIndex, clipped.start),
      this.#cutAtCoordinate(beforeIndex, afterIndex, clipped.end),
    );
  }

  #cutsFromInsideIndex(area: Area, insideIndex: number): InnerPathCuts {
    const lastIndex = this.#coords.length - 1;
    let start: BoundaryCut;
    let end: BoundaryCut;

    if (insideIndex === 0 || area.includes(this.#coords.get(0))) {
      start = BoundaryCut.atIndex(0, this.#coords.get(0));
    } else {
      const startBoundary = this.#findBoundaryIndices(area, insideIndex, 0);
      const beforeIndex = startBoundary.outsideIndex;
      const afterIndex = startBoundary.insideIndex;
      const cuts = this.#cutsOnSegment(area, beforeIndex, afterIndex);
      start = cuts?.start()
        ?? BoundaryCut.atIndex(afterIndex, this.#coords.get(afterIndex));
    }

    if (insideIndex === lastIndex || area.includes(this.#coords.get(lastIndex))) {
      end = BoundaryCut.atIndex(lastIndex, this.#coords.get(lastIndex));
    } else {
      const endBoundary = this.#findBoundaryIndices(area, insideIndex, lastIndex);
      const beforeIndex = endBoundary.insideIndex;
      const afterIndex = endBoundary.outsideIndex;
      const cuts = this.#cutsOnSegment(area, beforeIndex, afterIndex);
      end = cuts?.end()
        ?? BoundaryCut.atIndex(beforeIndex, this.#coords.get(beforeIndex));
    }

    return new InnerPathCuts(start, end);
  }

  /**
   * @param {Area} area
   * @returns The path boundaries inside the area, or null if they do not intersect.
   *
   * @precondition this.#area.contains(area)
   * @precondition area intersects this path
   * @postcondition start and end delimit the path's portion within area
   */
  findPathCuts(area: Area): InnerPathCuts | null {
    if (!this.#area.contains(area)) {
      throw new RangeError("The target area must fit inside the path's area.");
    }

    const candidate = this.#findCutCandidate(area);
    if (candidate === null) return null;
    if (candidate.kind === "segment") {
      return this.#cutsOnSegment(
        area,
        candidate.beforeIndex,
        candidate.afterIndex,
      );
    }
    return this.#cutsFromInsideIndex(area, candidate.index);
  }

  isEqualStep(other: MonotonicPath): boolean {
    return this.#step.isEqual(other.#step);
  }

  getArea(): Area {
    return this.#area;
  }

  toPrimitive() {
    const result = [];

    for (let index = 0; index < this.#coords.length; index++) {
      result.push(this.#coords.get(index).toPrimitive());
    }

    return result;
  }
}
