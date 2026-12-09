import type { AreaFactory } from "./AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";

export class AreaBuilder {
  #min: Coordinate;
  #max: Coordinate;
  #areaFactory: AreaFactory;

  constructor(coord: Coordinate, areaFactory: AreaFactory) {
    this.#min = coord;
    this.#max = coord;
    this.#areaFactory = areaFactory;
  }

  add(coord: Coordinate) {
    this.#min = this.#min.min(coord);
    this.#max = this.#max.max(coord);
    return this;
  }

  build() {
    return this.#areaFactory.create(
      this.#min,
      this.#max
    )
  }
}
