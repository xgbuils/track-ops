import type { Coordinate } from "./Coordinate.ts";
import type { CoordinateFactory } from "./CoordinateFactory.ts";

type Point = { longitude: number; latitude: number };
type Vector3 = { x: number; y: number; z: number };

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function cross(a: Point, b: Point): number {
  return a.longitude * b.latitude - a.latitude * b.longitude;
}

function samePosition(a: Point, b: Point): boolean {
  return a.longitude === b.longitude && a.latitude === b.latitude;
}

function toUnitVector(coord: Coordinate): Vector3 {
  const { longitude, latitude } = coord.toPrimitive();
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

function cross3(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function magnitude(vector: Vector3): number {
  return Math.sqrt(dot(vector, vector));
}

function midpoint(
  first: Coordinate,
  second: Coordinate,
  coordinateFactory: CoordinateFactory,
): Coordinate {
  const a = toUnitVector(first);
  const b = toUnitVector(second);
  const sum = { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  const length = magnitude(sum);
  if (length === 0) return first;

  return coordinateFactory.create(
    Math.atan2(sum.y, sum.x) * RAD_TO_DEG,
    Math.asin(sum.z / length) * RAD_TO_DEG,
  );
}

export class Segment {
  #start: Coordinate;
  #end: Coordinate;
  #coordinateFactory: CoordinateFactory;

  constructor(
    start: Coordinate,
    end: Coordinate,
    coordinateFactory: CoordinateFactory,
  ) {
    this.#start = start;
    this.#end = end;
    this.#coordinateFactory = coordinateFactory;
  }

  toPrimitive(): [
    { longitude: number; latitude: number },
    { longitude: number; latitude: number },
  ] {
    return [this.#start.toPrimitive(), this.#end.toPrimitive()];
  }

  isDegenerated(): boolean {
    return this.#start.isEqual(this.#end);
  }

  isWithinAngleTolerance(other: Segment): boolean {
    return this.#angleWith(other) <= this.#allowedAngleWith(other);
  }

  project(coordinate: Coordinate): Coordinate | null {
    const projection = coordinate.projectToSegment(this);
    if (projection === null) return null;

    const position = projection.toPrimitive();
    if (samePosition(position, this.#start.toPrimitive())) return this.#start;
    if (samePosition(position, this.#end.toPrimitive())) return this.#end;
    return this.#coordinateFactory.create(position.longitude, position.latitude);
  }

  intersection(other: Segment): Segment | null {
    const crossing = this.#crossingPoint(other);
    if (crossing !== null) {
      const exactIntersection = new Segment(crossing, crossing, this.#coordinateFactory);
      if (this.#angleWith(other) > this.#allowedAngleWith(other)) {
        return exactIntersection;
      }
      const candidates = this.#overlapCandidates(other, crossing);
      return this.#segmentFromCandidates(candidates) ?? exactIntersection;
    }

    if (this.#isDegenerate() || other.#isDegenerate()) {
      return this.#segmentFromCandidates(this.#overlapCandidates(other));
    }

    const contacts: Array<Coordinate> = [];
    for (const first of [this.#start, this.#end]) {
      for (const second of [other.#start, other.#end]) {
        if (first.isEqual(second)) {
          contacts.push(midpoint(first, second, this.#coordinateFactory));
        }
      }
    }
    if (this.#angleWith(other) > this.#allowedAngleWith(other)) {
      return this.#segmentFromCandidates(contacts);
    }

    return this.#segmentFromCandidates([
      ...contacts,
      ...this.#overlapCandidates(other),
    ]);
  }

  #crossingPoint(other: Segment): Coordinate | null {
    const p = this.#start.toPrimitive();
    const r = this.#start.diff(this.#end).toPrimitive();
    const qMinusP = this.#start.diff(other.#start).toPrimitive();
    const s = other.#start.diff(other.#end).toPrimitive();
    const denominator = cross(r, s);
    if (denominator === 0) return null;

    const t = cross(qMinusP, s) / denominator;
    const u = cross(qMinusP, r) / denominator;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    if (t === 0) return this.#start;
    if (t === 1) return this.#end;
    if (u === 0) return other.#start;
    if (u === 1) return other.#end;
    return this.#coordinateFactory.create(
      p.longitude + t * r.longitude,
      p.latitude + t * r.latitude,
    );
  }

  #isDegenerate(): boolean {
    return this.isDegenerated();
  }

  #angleWith(other: Segment): number {
    const firstNormal = cross3(
      toUnitVector(this.#start),
      toUnitVector(this.#end),
    );
    const secondNormal = cross3(
      toUnitVector(other.#start),
      toUnitVector(other.#end),
    );
    const firstLength = magnitude(firstNormal);
    const secondLength = magnitude(secondNormal);
    if (firstLength === 0 || secondLength === 0) return Infinity;

    const cosine = Math.min(
      1,
      Math.abs(dot(firstNormal, secondNormal) / (firstLength * secondLength)),
    );
    return Math.acos(cosine) * RAD_TO_DEG;
  }

  #allowedAngleWith(other: Segment): number {
    return Math.min(
      this.#start.getAngleTolerance(),
      other.#start.getAngleTolerance(),
    );
  }

  #overlapCandidates(
    other: Segment,
    crossing?: Coordinate,
  ): Array<Coordinate> {
    const candidates: Array<Coordinate> = [];
    const endpointPairs: Array<[Coordinate, Segment]> = [
      [this.#start, other],
      [this.#end, other],
      [other.#start, this],
      [other.#end, this],
    ];

    for (const [endpoint, target] of endpointPairs) {
      const projection = target.project(endpoint);
      if (projection === null) continue;

      const distance = endpoint.distance(projection);
      const tolerance = Math.min(
        endpointTolerance(endpoint),
        endpointTolerance(target.#start),
      );
      if (distance < tolerance) {
        candidates.push(midpoint(endpoint, projection, this.#coordinateFactory));
        continue;
      }
      if (crossing === undefined) continue;

      const boundary = this.#findToleranceBoundary(
        endpoint,
        crossing,
        target,
        tolerance,
      );
      if (boundary === null) continue;
      const boundaryProjection = target.project(boundary);
      if (boundaryProjection !== null) {
        candidates.push(
          midpoint(boundary, boundaryProjection, this.#coordinateFactory),
        );
      }
    }
    return candidates;
  }

  #findToleranceBoundary(
    endpoint: Coordinate,
    crossing: Coordinate,
    target: Segment,
    tolerance: number,
  ): Coordinate | null {
    let outsideDistance = 0;
    let insideDistance = endpoint.distance(crossing);
    if (insideDistance === 0) return null;

    const crossingProjection = target.project(crossing);
    if (
      crossingProjection === null
      || crossing.distance(crossingProjection) >= tolerance
    ) {
      return null;
    }

    while (true) {
      const middleDistance = (outsideDistance + insideDistance) / 2;
      if (middleDistance === outsideDistance || middleDistance === insideDistance) {
        break;
      }

      const candidate = endpoint.toPointWithDistance(crossing, middleDistance);
      const projection = target.project(candidate);
      if (projection !== null && candidate.distance(projection) < tolerance) {
        insideDistance = middleDistance;
      } else {
        outsideDistance = middleDistance;
      }
    }

    return endpoint.toPointWithDistance(crossing, insideDistance);
  }

  #segmentFromCandidates(candidates: Array<Coordinate>): Segment | null {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) {
      return new Segment(candidates[0], candidates[0], this.#coordinateFactory);
    }

    let first = candidates[0];
    let second = candidates[1];
    let farthestDistance = first.distance(second);
    for (let firstIndex = 0; firstIndex < candidates.length; firstIndex++) {
      for (let secondIndex = firstIndex + 1; secondIndex < candidates.length; secondIndex++) {
        const distance = candidates[firstIndex].distance(candidates[secondIndex]);
        if (distance > farthestDistance) {
          first = candidates[firstIndex];
          second = candidates[secondIndex];
          farthestDistance = distance;
        }
      }
    }

    const firstProjection = this.project(first);
    const secondProjection = this.project(second);
    if (
      firstProjection !== null
      && secondProjection !== null
      && this.#start.distance(firstProjection) > this.#start.distance(secondProjection)
    ) {
      [first, second] = [second, first];
    }

    if (samePosition(first.toPrimitive(), second.toPrimitive())) {
      return new Segment(first, first, this.#coordinateFactory);
    }
    return new Segment(first, second, this.#coordinateFactory);
  }
}

function endpointTolerance(coordinate: Coordinate): number {
  return coordinate.getTolerance();
}
