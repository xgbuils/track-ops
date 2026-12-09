import { CoordinateDiff } from "./CoordinateDiff.ts";
import type { Segment } from "./Segment.ts";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

type Vector3 = { x: number; y: number; z: number };

function toUnitVector(
  coord: { longitude: number; latitude: number },
): Vector3 {
  const { longitude, latitude } = coord;
  const longitudeRadians = longitude * DEG_TO_RAD;
  const latitudeRadians = latitude * DEG_TO_RAD;
  const latitudeRadius = Math.cos(latitudeRadians);
  return {
    x: latitudeRadius * Math.cos(longitudeRadians),
    y: latitudeRadius * Math.sin(longitudeRadians),
    z: Math.sin(latitudeRadians),
  };
}

function dot(a: Vector3, b: Vector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function magnitude(vector: Vector3): number {
  return Math.sqrt(dot(vector, vector));
}

function angularDistance(a: Vector3, b: Vector3): number {
  return Math.atan2(magnitude(cross(a, b)), dot(a, b));
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(-1, value));
}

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
    return this.#radius * angularDistance(
      toUnitVector(this.toPrimitive()),
      toUnitVector(coord.toPrimitive()),
    );
  }

  toPointWithDistance(coord: Coordinate, distance: number): Coordinate {
    if (this.isEqual(coord)) {
      throw new RangeError("Cannot determine a direction from equal coordinates.");
    }

    const latitude1 = this.#latitude * DEG_TO_RAD;
    const longitude1 = this.#longitude * DEG_TO_RAD;
    const latitude2 = coord.#latitude * DEG_TO_RAD;
    const longitude2 = coord.#longitude * DEG_TO_RAD;
    const deltaLongitude = longitude2 - longitude1;
    const bearing = Math.atan2(
      Math.sin(deltaLongitude) * Math.cos(latitude2),
      Math.cos(latitude1) * Math.sin(latitude2)
        - Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(deltaLongitude),
    );
    const angularDistance = distance / this.#radius;

    const latitude = Math.asin(
      Math.sin(latitude1) * Math.cos(angularDistance)
        + Math.cos(latitude1) * Math.sin(angularDistance) * Math.cos(bearing),
    );
    const longitude = longitude1 + Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitude1),
      Math.cos(angularDistance) - Math.sin(latitude1) * Math.sin(latitude),
    );

    return this.#coordinateAt(
      longitude * RAD_TO_DEG,
      latitude * RAD_TO_DEG,
    );
  }

  projectToSegment(segment: Segment): Coordinate | null {
    const [start, end] = segment.toPrimitive();
    const startVector = toUnitVector(start);
    const endVector = toUnitVector(end);
    const pointVector = toUnitVector(this.toPrimitive());
    const normal = cross(startVector, endVector);
    const normalLength = magnitude(normal);
    const startToEndAngle = angularDistance(startVector, endVector);
    const angularTolerance = this.#tolerance / this.#radius;

    if (normalLength === 0) {
      return dot(startVector, endVector) > 0
        ? this.#coordinateAt(start.longitude, start.latitude)
        : null;
    }
    if (startToEndAngle * this.#radius <= this.#tolerance) {
      return this.#coordinateAt(start.longitude, start.latitude);
    }
    if ((Math.PI - startToEndAngle) * this.#radius <= this.#tolerance) return null;

    const unitNormal = {
      x: normal.x / normalLength,
      y: normal.y / normalLength,
      z: normal.z / normalLength,
    };
    const normalComponent = dot(pointVector, unitNormal);
    const projectedVector = {
      x: pointVector.x - normalComponent * unitNormal.x,
      y: pointVector.y - normalComponent * unitNormal.y,
      z: pointVector.z - normalComponent * unitNormal.z,
    };
    const projectedLength = magnitude(projectedVector);
    const angleFromAmbiguousPole = Math.atan2(
      projectedLength,
      Math.abs(normalComponent),
    );
    if (angleFromAmbiguousPole <= angularTolerance) return null;

    const projection = {
      x: projectedVector.x / projectedLength,
      y: projectedVector.y / projectedLength,
      z: projectedVector.z / projectedLength,
    };
    const startToProjectionAngle = angularDistance(startVector, projection);
    const projectionToEndAngle = angularDistance(projection, endVector);

    if (
      (startToProjectionAngle + projectionToEndAngle - startToEndAngle)
        * this.#radius > this.#tolerance
    ) {
      return null;
    }
    if (startToProjectionAngle <= angularTolerance) {
      return this.#coordinateAt(start.longitude, start.latitude);
    }
    if (projectionToEndAngle <= angularTolerance) {
      return this.#coordinateAt(end.longitude, end.latitude);
    }

    return this.#coordinateAt(
      Math.atan2(projection.y, projection.x) * RAD_TO_DEG,
      Math.asin(clampUnit(projection.z)) * RAD_TO_DEG,
    );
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
