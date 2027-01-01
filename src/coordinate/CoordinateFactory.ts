import { Coordinate } from "./Coordinate.ts";
import { SphericalCoordinates } from "../spheric-geometry/SphericalCoordinates.ts";
import type { UnitVector3 } from "../spheric-geometry/UnitVector3.ts";

export class CoordinateFactory {
  #radius: number;
  #tolerance: number;

  constructor(radius: number, tolerance: number) {
    this.#radius = radius;
    this.#tolerance = tolerance;
  }

  create(longitude: number, latitude: number): Coordinate {
    return new Coordinate(
      longitude,
      latitude,
      this.#radius,
      this.#tolerance,
    );
  }

  createFromUnitVector(vector: UnitVector3): Coordinate {
    const position = SphericalCoordinates.fromUnitVector(vector);
    return this.create(position.longitude, position.latitude);
  }
}
