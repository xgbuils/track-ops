import { Coordinate } from "./Coordinate.ts";

export class CoordinateFactory {
  #radius: number;
  #tolerance: number;
  #angleTolerance: number;

  constructor(radius: number, tolerance: number, angleTolerance: number) {
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#angleTolerance = angleTolerance;
  }

  create(longitude: number, latitude: number): Coordinate {
    return new Coordinate(
      longitude,
      latitude,
      this.#radius,
      this.#tolerance,
      this.#angleTolerance,
    );
  }
}
