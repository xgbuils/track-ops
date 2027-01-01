import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { MonotonicPath } from "../monotonic-path/MonotonicPath.ts";
import type { MonotonicPathBuilder } from "../monotonic-path/MonotonicPathBuilder.ts";
import type { MonotonicPathBuilderFactory } from "./MonotonicPathBuilderFactory.ts";

export class MonotonicPathSequenceBuilder {
  #subpaths: Array<MonotonicPath>;
  #current: MonotonicPathBuilder;
  #lastCoord: Coordinate;
  #factory: MonotonicPathBuilderFactory;

  constructor(
    coord1: Coordinate,
    coord2: Coordinate,
    factory: MonotonicPathBuilderFactory,
  ) {
    this.#factory = factory;
    this.#subpaths = [];
    this.#current = factory.create(coord1, coord2);
    this.#lastCoord = coord2;
  }

  add(coord: Coordinate): this {
    if (this.#lastCoord.isEqual(coord)) {
      return this;
    }

    if (this.#current.add(coord)) {
      this.#lastCoord = coord;
      return this;
    }

    this.#subpaths.push(this.#current.build());
    this.#current = this.#factory.create(this.#lastCoord, coord);
    this.#lastCoord = coord;
    return this;
  }

  build(): MonotonicPath[] {
    return [...this.#subpaths, this.#current.build()];
  }
}
