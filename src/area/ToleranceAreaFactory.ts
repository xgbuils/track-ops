import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import type { Area } from "./Area.ts";
import { AreaFactory } from "./AreaFactory.ts";

export class ToleranceAreaFactory {
  #coordinateFactory: CoordinateFactory;
  #areaFactory: AreaFactory;

  constructor(coordinateFactory: CoordinateFactory) {
    this.#coordinateFactory = coordinateFactory;
    this.#areaFactory = new AreaFactory(coordinateFactory);
  }

  create(start: Coordinate, end: Coordinate): Area {
    const first = start.toPrimitive();
    const second = end.toPrimitive();
    const west = Math.min(first.longitude, second.longitude);
    const east = Math.max(first.longitude, second.longitude);
    const south = Math.min(first.latitude, second.latitude);
    const north = Math.max(first.latitude, second.latitude);
    const midpoint = this.#coordinateFactory.create(
      (west + east) / 2,
      (south + north) / 2,
    );
    
    const { longitude, latitude } =
      midpoint.angularTolerance();
    const startPoint = this.#coordinateFactory.create(
      west - longitude,
      south - latitude,
    );
    const endPoint = this.#coordinateFactory.create(
      east + longitude,
      north + latitude,
    );

    return this.#areaFactory.create(startPoint, endPoint);
  }
}
