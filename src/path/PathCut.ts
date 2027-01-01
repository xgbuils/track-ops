import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { BoundaryCut } from "../monotonic-path/BoundaryCut.ts";

export class PathCut {
  #subpathIndex: number;
  #boundaryCut: BoundaryCut;

  constructor(subpathIndex: number, boundaryCut: BoundaryCut) {
    this.#subpathIndex = subpathIndex;
    this.#boundaryCut = boundaryCut;
  }

  subpathIndex(): number {
    return this.#subpathIndex;
  }

  boundaryCut(): BoundaryCut {
    return this.#boundaryCut;
  }

  coord(): Coordinate {
    return this.#boundaryCut.coord();
  }

  isEqual(other: PathCut): boolean {
    return this.#subpathIndex === other.#subpathIndex
      && this.coord().isEqual(other.coord());
  }
}
