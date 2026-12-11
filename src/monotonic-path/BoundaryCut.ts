import type { Coordinate } from "../coordinate/Coordinate.ts";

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

  atIndex(): number | null {
    return this.#atIndex;
  }

  beforeIndex(): number | null {
    return this.#beforeIndex;
  }

  afterIndex(): number | null {
    return this.#afterIndex;
  }
}
