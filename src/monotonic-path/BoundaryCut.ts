import type { Coordinate } from "../coordinate/Coordinate.ts";

export type BoundaryCutLocation =
  | { kind: "vertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class BoundaryCut {
  #coord: Coordinate;
  #atIndex: number | null;
  #beforeIndex: number | null;
  #afterIndex: number | null;
  #t: number | null;

  private constructor(
    coord: Coordinate,
    atIndex: number | null,
    beforeIndex: number | null,
    afterIndex: number | null,
    t: number | null,
  ) {
    this.#coord = coord;
    this.#atIndex = atIndex;
    this.#beforeIndex = beforeIndex;
    this.#afterIndex = afterIndex;
    this.#t = t;
  }

  static atIndex(index: number, coord: Coordinate): BoundaryCut {
    return new BoundaryCut(coord, index, null, null, null);
  }

  static between(
    beforeIndex: number,
    afterIndex: number,
    coord: Coordinate,
    t: number,
  ): BoundaryCut {
    return new BoundaryCut(coord, null, beforeIndex, afterIndex, t);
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

  compareTo(other: BoundaryCut): number {
    return this.#orderKey() - other.#orderKey();
  }

  isEqual(other: BoundaryCut): boolean {
    return this.#coord.isEqual(other.#coord);
  }

  #orderKey(): number {
    if (this.#atIndex !== null) {
      return this.#atIndex;
    }
    if (this.#beforeIndex !== null && this.#t !== null) {
      return this.#beforeIndex + this.#t;
    }

    throw new RangeError("A path cut must identify a path index or segment.");
  }
}
