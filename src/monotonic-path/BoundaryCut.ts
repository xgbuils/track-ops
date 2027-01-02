import type { Coordinate } from "../coordinate/Coordinate.ts";

export type BoundaryCutLocation =
  | { kind: "vertex"; index: number }
  | { kind: "segment"; beforeIndex: number; afterIndex: number };

export class BoundaryCut {
  #coord: Coordinate;
  #position: number;

  private constructor(coord: Coordinate, position: number) {
    this.#coord = coord;
    this.#position = position;
  }

  static at(coord: Coordinate, position: number): BoundaryCut {
    return new BoundaryCut(coord, position);
  }

  coord(): Coordinate {
    return this.#coord;
  }

  location(): BoundaryCutLocation {
    if (Number.isInteger(this.#position)) {
      return { kind: "vertex", index: this.#position };
    }
    return {
      kind: "segment",
      beforeIndex: Math.floor(this.#position),
      afterIndex: Math.floor(this.#position) + 1,
    };
  }

  compareTo(other: BoundaryCut): number {
    return this.#position - other.#position;
  }

  isEqual(other: BoundaryCut): boolean {
    return this.#coord.isEqual(other.#coord);
  }
}
