import type { Segment } from "../segment/Segment.ts";
import { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import { SphericalCoordinates } from "../spheric-geometry/SphericalCoordinates.ts";
import { CoordinateDiff } from "./CoordinateDiff.ts";

export class Coordinate {
  #longitude: number;
  #latitude: number;
  #radius: number;
  #tolerance: number;

  constructor(
    longitude: number,
    latitude: number,
    radius: number,
    tolerance: number,
  ) {
    this.#longitude = longitude;
    this.#latitude = latitude;
    this.#radius = radius;
    this.#tolerance = tolerance;
  }

  distance(coord: Coordinate): number {
    return this.#radius * SphericalCoordinates.toUnitVector(this.toPrimitive()).angularDistance(
      SphericalCoordinates.toUnitVector(coord.toPrimitive()),
    );
  }

  midpointWith(coord: Coordinate): Coordinate {
    const midpoint = GreatCircleArc.fromPositions(
      this.toPrimitive(),
      coord.toPrimitive(),
    ).midpoint();
    if (midpoint === null) return this;

    const position = SphericalCoordinates.fromUnitVector(midpoint);
    return this.#coordinateAt(position.longitude, position.latitude);
  }

  projectToSegment(segment: Segment): Coordinate | null {
    const [start, end] = segment.toPrimitive();
    const startVector = SphericalCoordinates.toUnitVector(start);
    const endVector = SphericalCoordinates.toUnitVector(end);
    const angularTolerance = this.#tolerance / this.#radius;
    const projection = new GreatCircleArc(startVector, endVector).project(
      SphericalCoordinates.toUnitVector(this.toPrimitive()),
      angularTolerance,
    );
    if (projection === null) return null;
    if (projection === startVector) {
      return this.#coordinateAt(start.longitude, start.latitude);
    }
    if (projection === endVector) {
      return this.#coordinateAt(end.longitude, end.latitude);
    }
    const position = SphericalCoordinates.fromUnitVector(projection);
    return this.#coordinateAt(position.longitude, position.latitude);
  }

  #coordinateAt(longitude: number, latitude: number): Coordinate {
    return new Coordinate(
      longitude,
      latitude,
      this.#radius,
      this.#tolerance,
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

  /**
   * @returns the coordinate at `parameter` toward `target`: 0 returns `this`,
   * 1 returns `target`, and negative values extend in the opposite direction.
   * The result preserves `this` radius and tolerance.
   */
  toward(target: Coordinate, parameter: number): Coordinate {
    if (parameter === 0) return this;
    if (parameter === 1) return target;

    const { longitudeDiff, latitudeDiff } = this.diff(target).toPrimitive();
    return this.#coordinateAt(
      this.#longitude + parameter * longitudeDiff,
      this.#latitude + parameter * latitudeDiff,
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
