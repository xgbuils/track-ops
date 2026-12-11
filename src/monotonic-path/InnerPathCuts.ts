import type { BoundaryCut } from "./BoundaryCut.ts";

export class InnerPathCuts {
  #start: BoundaryCut;
  #end: BoundaryCut;

  constructor(start: BoundaryCut, end: BoundaryCut) {
    if (end.coord().diff(start.coord()).toSign() > 0) {
      this.#start = end;
      this.#end = start;
    } else {
      this.#start = start;
      this.#end = end;
    }
  }

  start(): BoundaryCut {
    return this.#start;
  }

  end(): BoundaryCut {
    return this.#end;
  }

  continuesWith(next: InnerPathCuts): boolean {
    return this.#end.coord().isEqual(next.#start.coord());
  }

  mergedWith(next: InnerPathCuts): InnerPathCuts {
    return new InnerPathCuts(this.#start, next.#end);
  }
}
