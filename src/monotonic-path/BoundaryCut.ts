import type { Coordinate } from "../coordinate/Coordinate.ts";

export type BoundaryCutLocation =
  | { kind: "vertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class BoundaryCut {
  #coord: Coordinate;
  #atIndex: number | null;
  #beforeIndex: number | null;
  #afterIndex: number | null;

  private constructor(
    coord: Coordinate,
    atIndex: number | null,
    beforeIndex: number | null,
    afterIndex: number | null,
  ) {
    this.#coord = coord;
    this.#atIndex = atIndex;
    this.#beforeIndex = beforeIndex;
    this.#afterIndex = afterIndex;
  }

  static atIndex(index: number, coord: Coordinate): BoundaryCut {
    return new BoundaryCut(coord, index, null, null);
  }

  static between(
    beforeIndex: number,
    afterIndex: number,
    coord: Coordinate,
  ): BoundaryCut {
    return new BoundaryCut(coord, null, beforeIndex, afterIndex);
  }

  coord(): Coordinate {
    return this.#coord;
  }

  location(): BoundaryCutLocation {
    if (this.#atIndex !== null) {
      return { kind: "vertex", index: this.#atIndex };
    }
    if (this.#beforeIndex !== null && this.#afterIndex !== null) {
      return {
        kind: "segment",
        beforeIndex: this.#beforeIndex,
        afterIndex: this.#afterIndex,
      };
    }

    throw new RangeError("A path cut must identify a path index or segment.");
  }
}
