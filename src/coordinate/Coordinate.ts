import { CoordinateDiff } from "./CoordinateDiff.ts";
import type { Segment } from "./Segment.ts";
import { GreatCircleArc } from "./GreatCircleArc.ts";
import {
  destination,
  fromUnitVector,
  toUnitVector,
} from "./SphericalCoordinates.ts";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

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

  getAngleTolerance(): number {
    return this.#angleTolerance;
  }

  getTolerance(): number {
    return this.#tolerance;
  }

  angularTolerance(): { longitude: number; latitude: number } {
    const angularToleranceRadians = this.#tolerance / this.#radius;
    const latitudeTolerance = angularToleranceRadians * RAD_TO_DEG;
    const longitudeRatio = Math.sin(angularToleranceRadians)
      / Math.cos(this.#latitude * DEG_TO_RAD);
    const longitudeTolerance = longitudeRatio >= 1
      ? 180
      : Math.asin(longitudeRatio) * RAD_TO_DEG;

    return {
      longitude: longitudeTolerance,
      latitude: latitudeTolerance,
    };
  }

  distance(coord: Coordinate): number {
    return this.#radius * toUnitVector(this.toPrimitive()).angularDistance(
      toUnitVector(coord.toPrimitive()),
    );
  }

  midpointWith(coord: Coordinate): Coordinate {
    const midpoint = new GreatCircleArc(
      toUnitVector(this.toPrimitive()),
      toUnitVector(coord.toPrimitive()),
    ).midpoint();
    if (midpoint === null) return this;

    const position = fromUnitVector(midpoint);
    return this.#coordinateAt(position.longitude, position.latitude);
  }

  toPointWithDistance(coord: Coordinate, distance: number): Coordinate {
    if (this.isEqual(coord)) {
      throw new RangeError("Cannot determine a direction from equal coordinates.");
    }

    const position = destination(
      this.toPrimitive(),
      coord.toPrimitive(),
      distance,
      this.#radius,
    );
    return this.#coordinateAt(position.longitude, position.latitude);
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
