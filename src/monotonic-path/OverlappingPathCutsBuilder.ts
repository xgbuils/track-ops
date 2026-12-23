import type { PathSection } from "./PathSection.ts";

export type OverlappingPathCuts = [PathSection, PathSection];

export class OverlappingPathCutsBuilder {
  #overlaps: Array<OverlappingPathCuts>;

  constructor() {
    this.#overlaps = [];
  }

  add(cutsA: PathSection, cutsB: PathSection): void {
    const lastIndex = this.#overlaps.length - 1;
    const previous = this.#overlaps[lastIndex];
    if (previous !== undefined) {
      const [previousA, previousB] = previous;
      if (previousA.continuesWith(cutsA) && previousB.continuesWith(cutsB)) {
        this.#overlaps[lastIndex] = [
          previousA.mergedWith(cutsA),
          previousB.mergedWith(cutsB),
        ];
        return;
      }
    }

    this.#overlaps.push([cutsA, cutsB]);
  }

  build(): Array<OverlappingPathCuts> {
    return this.#overlaps;
  }
}
