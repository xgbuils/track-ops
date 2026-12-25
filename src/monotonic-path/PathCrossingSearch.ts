import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";

export type CutCandidate =
  | { kind: "insideVertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class PathCrossingSearch {
  #path: MonotonicPath;
  #area: Area;
  #areaFactory: AreaFactory;

  constructor(path: MonotonicPath, area: Area, areaFactory: AreaFactory) {
    this.#path = path;
    this.#area = area;
    this.#areaFactory = areaFactory;
  }

  findCutCandidate(): CutCandidate | null {
    const lastIndex = this.#path.length - 1;
    if (this.#area.includes(this.#path.get(0))) {
      return { kind: "insideVertex", index: 0 };
    }
    if (this.#area.includes(this.#path.get(lastIndex))) {
      return { kind: "insideVertex", index: lastIndex };
    }

    let firstIndex = 0;
    let finalIndex = lastIndex;
    while (finalIndex - firstIndex > 1) {
      const middleIndex = Math.floor((firstIndex + finalIndex) / 2);
      const middleCoord = this.#path.get(middleIndex);
      if (this.#area.includes(middleCoord)) {
        return { kind: "insideVertex", index: middleIndex };
      }

      // In a monotonic path the vertices inside the area form one contiguous
      // range, so an outside middle vertex can only overlap on one side.
      if (this.#overlapsArea(firstIndex, middleIndex)) {
        finalIndex = middleIndex;
      } else if (this.#overlapsArea(middleIndex, finalIndex)) {
        firstIndex = middleIndex;
      } else {
        return null;
      }
    }

    return { kind: "segment", beforeIndex: firstIndex, afterIndex: finalIndex };
  }

  findBoundaryIndices(
    insideIndex: number,
    outsideIndex: number,
  ): { insideIndex: number; outsideIndex: number } {
    while (Math.abs(insideIndex - outsideIndex) > 1) {
      const middleIndex = Math.floor((insideIndex + outsideIndex) / 2);
      if (this.#area.includes(this.#path.get(middleIndex))) {
        insideIndex = middleIndex;
      } else {
        outsideIndex = middleIndex;
      }
    }
    return { insideIndex, outsideIndex };
  }

  #overlapsArea(firstIndex: number, lastIndex: number): boolean {
    return this.#areaFactory.create(
      this.#path.get(firstIndex),
      this.#path.get(lastIndex),
    ).computeOverlap(this.#area) !== null;
  }
}
