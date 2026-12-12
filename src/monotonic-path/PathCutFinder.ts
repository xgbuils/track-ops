import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { InnerPathCuts } from "./InnerPathCuts.ts";
import { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";

type CutCandidate =
  | { kind: "insideVertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class PathCutFinder {
  #path: MonotonicPath;
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;

  constructor(
    path: MonotonicPath,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
  ) {
    this.#path = path;
    this.#areaFactory = areaFactory;
    this.#segmentFactory = segmentFactory;
  }

  /**
   * @param {Area} area
   * @returns The path boundaries inside the area, or null if they do not intersect.
   *
   * @precondition area fits inside the path's area
   * @precondition area intersects this path
   * @postcondition start and end delimit the path's portion within area
   */
  execute(area: Area): InnerPathCuts | null {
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

  #overlapsArea(area: Area, firstIndex: number, lastIndex: number): boolean {
    return this.#areaFactory.create(
      this.#path.get(firstIndex),
      this.#path.get(lastIndex),
    ).getOverlap(area) !== null;
  }

  #findCutCandidate(area: Area): CutCandidate | null {
    const lastIndex = this.#path.length - 1;
    if (area.includes(this.#path.get(0))) {
      return { kind: "insideVertex", index: 0 };
    }
    if (area.includes(this.#path.get(lastIndex))) {
      return { kind: "insideVertex", index: lastIndex };
    }

    let firstIndex = 0;
    let finalIndex = lastIndex;
    while (finalIndex - firstIndex > 1) {
      const middleIndex = Math.floor((firstIndex + finalIndex) / 2);
      const middleCoord = this.#path.get(middleIndex);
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
      if (area.includes(this.#path.get(middleIndex))) {
        insideIndex = middleIndex;
      } else {
        outsideIndex = middleIndex;
      }
    }
    return { insideIndex, outsideIndex };
  }

  #cutsOnSegment(
    area: Area,
    beforeIndex: number,
    afterIndex: number,
  ): InnerPathCuts | null {
    const beforeCoord = this.#path.get(beforeIndex);
    const afterCoord = this.#path.get(afterIndex);
    const clipped = area.clipSegment(beforeCoord, afterCoord);
    if (clipped === null) return null;

    const clippedSegment = this.#segmentFactory.create(
      clipped.start,
      clipped.end,
    );
    const cursor = new MonotonicPathCursor(
      this.#path,
      beforeCoord,
      afterCoord,
      beforeIndex,
      afterIndex,
      this.#segmentFactory,
    );
    return cursor.cutsAtSegment(clippedSegment);
  }

  #cutsFromInsideIndex(area: Area, insideIndex: number): InnerPathCuts {
    const lastIndex = this.#path.length - 1;
    let start: BoundaryCut;
    let end: BoundaryCut;

    if (insideIndex === 0 || area.includes(this.#path.get(0))) {
      start = BoundaryCut.atIndex(0, this.#path.get(0));
    } else {
      const startBoundary = this.#findBoundaryIndices(area, insideIndex, 0);
      const beforeIndex = startBoundary.outsideIndex;
      const afterIndex = startBoundary.insideIndex;
      const cuts = this.#cutsOnSegment(area, beforeIndex, afterIndex);
      start = cuts?.start()
        ?? BoundaryCut.atIndex(afterIndex, this.#path.get(afterIndex));
    }

    if (insideIndex === lastIndex || area.includes(this.#path.get(lastIndex))) {
      end = BoundaryCut.atIndex(lastIndex, this.#path.get(lastIndex));
    } else {
      const endBoundary = this.#findBoundaryIndices(area, insideIndex, lastIndex);
      const beforeIndex = endBoundary.insideIndex;
      const afterIndex = endBoundary.outsideIndex;
      const cuts = this.#cutsOnSegment(area, beforeIndex, afterIndex);
      end = cuts?.end()
        ?? BoundaryCut.atIndex(beforeIndex, this.#path.get(beforeIndex));
    }

    return new InnerPathCuts(start, end);
  }
}
