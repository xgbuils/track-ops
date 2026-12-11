import { CoordinateDiff } from "./CoordinateDiff.ts";
import type { Segment } from "../segment/Segment.ts";
import { Angle } from "../spheric-geometry/Angle.ts";
import { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import {
  fromUnitVector,
  longitudeSpanForAngularDistance,
  toUnitVector,
} from "../spheric-geometry/SphericalCoordinates.ts";

export class Coordinate {
  #longitude: number;
  #latitude: number;
  #radius: number;
  #tolerance: number;
  #angleTolerance: number;

  constructor(
    longitude: number,
    latitude: number,
    radius: number,
    tolerance: number,
    angleTolerance: number,
  ) {
    this.#longitude = longitude;
    this.#latitude = latitude;
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#angleTolerance = angleTolerance;
  }

  angularTolerance(): { longitude: number; latitude: number } {
    const angularToleranceRadians = this.#tolerance / this.#radius;

    return {
      latitude: Angle.toDegrees(angularToleranceRadians),
      longitude: Angle.toDegrees(
        longitudeSpanForAngularDistance(
          this.#latitude,
          angularToleranceRadians,
        ),
      ),
    };
  }

  distance(coord: Coordinate): number {
    return this.#radius * toUnitVector(this.toPrimitive()).angularDistance(
      toUnitVector(coord.toPrimitive()),
    );
  }

  midpointWith(coord: Coordinate): Coordinate {
    const midpoint = this.arcWith(coord).midpoint();
    if (midpoint === null) return this;

    const position = fromUnitVector(midpoint);
    return this.#coordinateAt(position.longitude, position.latitude);
  }

  arcWith(coord: Coordinate): GreatCircleArc {
    return new GreatCircleArc(
      toUnitVector(this.toPrimitive()),
      toUnitVector(coord.toPrimitive()),
    );
  }

  projectToSegment(segment: Segment): Coordinate | null {
    const [start, end] = segment.toPrimitive();
    const startVector = toUnitVector(start);
    const endVector = toUnitVector(end);
    const angularTolerance = this.#tolerance / this.#radius;
    const projection = new GreatCircleArc(startVector, endVector).project(
      toUnitVector(this.toPrimitive()),
      angularTolerance,
    );
    if (projection === null) return null;
    if (projection === startVector) {
      return this.#coordinateAt(start.longitude, start.latitude);
    }
    if (projection === endVector) {
      return this.#coordinateAt(end.longitude, end.latitude);
    }
    const position = fromUnitVector(projection);
    return this.#coordinateAt(position.longitude, position.latitude);
  }

  #coordinateAt(longitude: number, latitude: number): Coordinate {
    return new Coordinate(
      longitude,
      latitude,
      this.#radius,
      this.#tolerance,
      this.#angleTolerance,
    );
  }

  isEqual(coord: Coordinate): boolean {
    return this.distance(coord) < this.#tolerance;
  }

  diff(coord: Coordinate) {
    return new CoordinateDiff(
      coord.#longitude - this.#longitude,
      coord.#latitude - this.#latitude,
    );
  }

  min(coord: Coordinate) {
    return this.#coordinateAt(
      Math.min(this.#longitude, coord.#longitude),
      Math.min(this.#latitude, coord.#latitude),
    );
  }

  max(coord: Coordinate) {
    return this.#coordinateAt(
      Math.max(this.#longitude, coord.#longitude),
      Math.max(this.#latitude, coord.#latitude),
    );
  }

  toString() {
    return `(${this.#longitude}, ${this.#latitude})`;
  }

  toPrimitive() {
    return {
      longitude: this.#longitude,
      latitude: this.#latitude,
    }
  }
}
