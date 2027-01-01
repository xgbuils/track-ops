import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { MonotonicPathBuilderFactory } from "./MonotonicPathBuilderFactory.ts";
import { MonotonicPathSequenceBuilder } from "./MonotonicPathSequenceBuilder.ts";
import { Path } from "./Path.ts";

export class PathBuilder {
  #sequence: MonotonicPathSequenceBuilder;
  #factory: MonotonicPathBuilderFactory;

  constructor(
    coord1: Coordinate,
    coord2: Coordinate,
    factory: MonotonicPathBuilderFactory,
  ) {
    this.#factory = factory;
    this.#sequence = new MonotonicPathSequenceBuilder(coord1, coord2, factory);
  }

  add(coord: Coordinate): this {
    this.#sequence.add(coord);
    return this;
  }

  build(): Path {
    return new Path(this.#sequence.build(), this.#factory);
  }
}
