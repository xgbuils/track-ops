import type { InnerPathCuts } from "./InnerPathCuts.ts";

export type OverlappingPathCuts = [InnerPathCuts, InnerPathCuts];

export class OverlappingPathCutsBuilder {
  #overlaps: Array<OverlappingPathCuts>;

  constructor() {
    this.#overlaps = [];
  }

  add(cutsA: InnerPathCuts, cutsB: InnerPathCuts): void {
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
