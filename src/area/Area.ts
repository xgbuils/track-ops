import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";

export class Area {
  #north: number;
  #south: number;
  #east: number;
  #west: number;
  #northEast: Coordinate;
  #southEast: Coordinate;
  #northWest: Coordinate;
  #southWest: Coordinate;
  #coordinateFactory: CoordinateFactory;

  constructor(
    north: number,
    south: number,
    east: number,
    west: number,
    coordinateFactory: CoordinateFactory
  ) {
    this.#north = north;
    this.#south = south;
    this.#east = east;
    this.#west = west;
    this.#northEast = coordinateFactory.create(this.#east, this.#north);
    this.#southEast = coordinateFactory.create(this.#east, this.#south);
    this.#northWest = coordinateFactory.create(this.#west, this.#north);
    this.#southWest = coordinateFactory.create(this.#west, this.#south);
    this.#coordinateFactory = coordinateFactory;
  }

  isVertex(coord: Coordinate) {
    return coord.isEqual(this.#northEast) || coord.isEqual(this.#southEast) 
      || coord.isEqual(this.#northWest) || coord.isEqual(this.#southWest)
  }

  #clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  isBorder(coord: Coordinate) {
    const { longitude, latitude } = coord.toPrimitive();
    const clampedLongitude = this.#clamp(longitude, this.#west, this.#east);
    const clampedLatitude = this.#clamp(latitude, this.#south, this.#north);

    const northProjection = this.#coordinateFactory.create(clampedLongitude, this.#north);
    const southProjection = this.#coordinateFactory.create(clampedLongitude, this.#south);
    const eastProjection = this.#coordinateFactory.create(this.#east, clampedLatitude);
    const westProjection = this.#coordinateFactory.create(this.#west, clampedLatitude);

    return [northProjection, southProjection, eastProjection, westProjection].some(
      (cross) => cross.isEqual(coord)
    );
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

  getOverlap(area: Area): Area | null {
    if (this.isOverlapping(area)) {
      return new Area(
        Math.min(this.#north, area.#north),
        Math.max(this.#south, area.#south),
        Math.min(this.#east, area.#east),
        Math.max(this.#west, area.#west),
        this.#coordinateFactory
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

  clipSegment(
    start: Coordinate,
    end: Coordinate,
  ): { start: Coordinate; end: Coordinate } | null {
    const first = start.toPrimitive();
    const last = end.toPrimitive();
    const deltaLongitude = last.longitude - first.longitude;
    const deltaLatitude = last.latitude - first.latitude;
    let startParameter = 0;
    let endParameter = 1;

    const constraints = [
      [-deltaLongitude, first.longitude - this.#west],
      [deltaLongitude, this.#east - first.longitude],
      [-deltaLatitude, first.latitude - this.#south],
      [deltaLatitude, this.#north - first.latitude],
    ];

    for (const [direction, distance] of constraints) {
      if (direction === 0) {
        if (distance < 0) return null;
        continue;
      }

      const parameter = distance / direction;
      if (direction < 0) {
        startParameter = Math.max(startParameter, parameter);
      } else {
        endParameter = Math.min(endParameter, parameter);
      }
      if (startParameter > endParameter) return null;
    }

    const coordinateAt = (parameter: number): Coordinate => {
      if (parameter === 0) return start;
      if (parameter === 1) return end;
      return this.#coordinateFactory.create(
        first.longitude + parameter * deltaLongitude,
        first.latitude + parameter * deltaLatitude,
      );
    };

    if (startParameter === endParameter) {
      const point = coordinateAt(startParameter);
      return { start: point, end: point };
    }

    return {
      start: coordinateAt(startParameter),
      end: coordinateAt(endParameter),
    };
  }
}
