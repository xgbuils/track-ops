import type { PathSection } from "./PathSection.ts";

export type OverlappingPathCuts = [PathSection, PathSection];

export class OverlappingPathCutsBuilder {
  #overlaps: Array<OverlappingPathCuts>;
  #current: [PathSection, PathSection] | null;

  constructor() {
    this.#overlaps = [];
    this.#current = null;
  }

  add(cutsA: PathSection, cutsB: PathSection): void {
    if (!this.#current) {
      this.#push(cutsA, cutsB);
      return;
    }
    const [previousA, previousB] = this.#current;
    if (previousA.continuesWith(cutsA) && previousB.continuesWith(cutsB)) {
      this.#current = [
        previousA.mergedWith(cutsA),
        previousB.mergedWith(cutsB),
      ];
      this.#overlaps[this.#overlaps.length - 1] = this.#current;
      return;
    }

    this.#push(cutsA, cutsB);
  }

  #push(cutsA: PathSection, cutsB: PathSection): void {
    this.#current = [cutsA, cutsB];
    this.#overlaps.push(this.#current);
  }

  build(): Array<OverlappingPathCuts> {
    return this.#overlaps;
  }
}
