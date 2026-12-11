import { Coordinate } from "./Coordinate.ts";
import { fromUnitVector } from "../spheric-geometry/SphericalCoordinates.ts";
import type { UnitVector3 } from "../spheric-geometry/UnitVector3.ts";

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

  createFromUnitVector(vector: UnitVector3): Coordinate {
    const position = fromUnitVector(vector);
    return this.create(position.longitude, position.latitude);
  }
}
