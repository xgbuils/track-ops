import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { Area } from "./Area.ts";

export class AreaFactory {
  #radius: number;
  #tolerance: number;
  #coordinateFactory: CoordinateFactory;

  constructor(
    radius: number,
    tolerance: number,
    coordinateFactory: CoordinateFactory,
  ) {
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#coordinateFactory = coordinateFactory;
  }

  create(coord1: Coordinate, coord2: Coordinate): Area {
    const a = coord1.toPrimitive();
    const b = coord2.toPrimitive();
    const north = Math.max(a.latitude, b.latitude);
    const south = Math.min(a.latitude, b.latitude);
    const east = Math.max(a.longitude, b.longitude);
    const west = Math.min(a.longitude, b.longitude);
    return new Area(
      north,
      south,
      east,
      west,
      this.#radius,
      this.#tolerance,
      this.#coordinateFactory
    );
  }
}
