import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { Angle } from "../spheric-geometry/Angle.ts";

export class Area {
  #north: number;
  #south: number;
  #east: number;
  #west: number;
  #radius: number;
  #tolerance: number;
  #coordinateFactory: CoordinateFactory;

  constructor(
    north: number,
    south: number,
    east: number,
    west: number,
    radius: number,
    tolerance: number,
    coordinateFactory: CoordinateFactory
  ) {
    this.#north = north;
    this.#south = south;
    this.#east = east;
    this.#west = west;
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#coordinateFactory = coordinateFactory;
  }

  isVertex(coord: Coordinate) {
    return [
      this.#coordinateFactory.create(this.#east, this.#north),
      this.#coordinateFactory.create(this.#east, this.#south),
      this.#coordinateFactory.create(this.#west, this.#north),
      this.#coordinateFactory.create(this.#west, this.#south),
    ].some((vertex) => coord.isEqual(vertex));
  }

  isBorder(coord: Coordinate) {
    const { longitude, latitude } = coord.toPrimitive();
    const clampedLongitude = Math.min(
      Math.max(longitude, this.#west),
      this.#east,
    );
    const clampedLatitude = Math.min(
      Math.max(latitude, this.#south),
      this.#north,
    );

    const northProjection = this.#coordinateFactory.create(clampedLongitude, this.#north);
    const southProjection = this.#coordinateFactory.create(clampedLongitude, this.#south);
    const eastProjection = this.#coordinateFactory.create(this.#east, clampedLatitude);
    const westProjection = this.#coordinateFactory.create(this.#west, clampedLatitude);

    return [northProjection, southProjection, eastProjection, westProjection].some(
      (cross) => cross.isEqual(coord)
    );
  }

  expandTolerance(): Area {
    const midpointLatitude = (this.#north + this.#south) / 2;
    const toleranceRadians = this.#tolerance / this.#radius;
    const latitudeMargin = Angle.toDegrees(toleranceRadians);
    const latitudeRadians = Angle.toRadians(midpointLatitude);
    const longitudeSpanRatio = Math.sin(toleranceRadians)
      / Math.cos(latitudeRadians);
    const longitudeMargin = Angle.toDegrees(
      longitudeSpanRatio >= 1 ? Math.PI : Math.asin(longitudeSpanRatio),
    );
    return this.#areaAt(
      this.#north + latitudeMargin,
      this.#south - latitudeMargin,
      this.#east + longitudeMargin,
      this.#west - longitudeMargin
    )
  }

  #isInner(coord: Coordinate) {
    const { longitude, latitude } = coord.toPrimitive();
    return latitude <= this.#north && latitude >= this.#south
      && longitude <= this.#east && longitude >= this.#west;
  }

  includes(coord: Coordinate) {
    return this.#isInner(coord) || this.isBorder(coord);
  }

  contains(area: Area) {
    return this.#isInner(this.#coordinateFactory.create(area.#west, area.#south)) 
      && this.#isInner(this.#coordinateFactory.create(area.#east, area.#north));
  }

  computeOverlap(area: Area): Area | null {
    if (this.isOverlapping(area)) {
      return this.#areaAt(
        Math.min(this.#north, area.#north),
        Math.max(this.#south, area.#south),
        Math.min(this.#east, area.#east),
        Math.max(this.#west, area.#west)
      )
    }
    return null;
  }

  isOverlapping(area: Area) {
    return this.#north >= area.#south && this.#east >= area.#west
      && area.#north >= this.#south && area.#east >= this.#west;
  }

  toPrimitive() {
    return {
      north: this.#north,
      south: this.#south,
      east: this.#east,
      west: this.#west,
    };
  }

  #areaAt(
    north: number,
    south: number,
    east: number,
    west: number,
  ) {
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
