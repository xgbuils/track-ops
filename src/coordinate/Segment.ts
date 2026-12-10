import type { Coordinate } from "./Coordinate.ts";
import type { CoordinateFactory } from "./CoordinateFactory.ts";
import { GreatCircleArc } from "./GreatCircleArc.ts";
import {
  fromUnitVector,
  geographicDelta,
  toUnitVector,
} from "./SphericalCoordinates.ts";
import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";

type Point = { longitude: number; latitude: number };

const RAD_TO_DEG = 180 / Math.PI;

function shouldReverse(start: Point, end: Point): boolean {
  const delta =
    geographicDelta(start, end);
  return (
    delta.longitude < 0 ||
    (delta.longitude === 0 && delta.latitude < 0)
  );
}

function tangentFrom(origin: UnitVector3, point: UnitVector3): UnitVector3 | null {
  const originPosition = origin.toPrimitive();
  const pointPosition = point.toPrimitive();
  const projection = origin.dot(point);
  const tangent = new Vector3(
    pointPosition.x - originPosition.x * projection,
    pointPosition.y - originPosition.y * projection,
    pointPosition.z - originPosition.z * projection,
  );
  return tangent.magnitude() === 0 ? null : UnitVector3.normalized(tangent);
}

function midpoint(
  first: Coordinate,
  second: Coordinate,
  coordinateFactory: CoordinateFactory,
): Coordinate {
  const midpoint = new GreatCircleArc(
    toUnitVector(first.toPrimitive()),
    toUnitVector(second.toPrimitive()),
  ).midpoint();
  if (midpoint === null) return first;

  const position = fromUnitVector(midpoint);
  return coordinateFactory.create(position.longitude, position.latitude);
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
    if (shouldReverse(start.toPrimitive(), end.toPrimitive())) {
      this.#start = end;
      this.#end = start;
    } else {
      this.#start = start;
      this.#end = end;
    }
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
    if (this.isDegenerated()) {
      return this.#start;
    }
    const projection = coordinate.projectToSegment(this);
    if (projection === null) return null;
    const extreme = [this.#start, this.#end].find((endpoint) =>
      endpoint.isEqual(projection)
    );
    return extreme ?? projection;
  }

  intersection(other: Segment): Segment | null {
    if (this.isDegenerated() || other.isDegenerated()) {
      return this.#degenerateIntersection(other);
    }

    const crossing = this.#crossingPoint(other);
    if (this.#angleWith(other) > this.#allowedAngleWith(other)) {
      return crossing === null
        ? null
        : new Segment(crossing, crossing, this.#coordinateFactory);
    }

    const start = this.#overlapEndpoint(
      this.#start, other.#start, this, other, crossing,
    );
    if (start === null) return this.#nearEndpointContact(other);

    const end = this.#overlapEndpoint(
      this.#end, other.#end, this, other, crossing,
    );
    if (end === null) {
      if (crossing !== null) return null;
      return this.#nearEndpointContact(other);
    }

    return new Segment(start, end, this.#coordinateFactory);
  }

  #nearEndpointContact(other: Segment): Segment | null {
    const endpoints = [
      [this.#start, other.#start],
      [this.#start, other.#end],
      [this.#end, other.#start],
      [this.#end, other.#end],
    ] as const;
    for (const [first, second] of endpoints) {
      if (!first.isEqual(second)) continue;
      const contact = midpoint(first, second, this.#coordinateFactory);
      return new Segment(contact, contact, this.#coordinateFactory);
    }
    return null;
  }

  #degenerateIntersection(other: Segment): Segment | null {
    const point = this.isDegenerated() ? this.#start : other.#start;
    const target = this.isDegenerated() ? other : this;
    const projection = target.project(point);
    if (projection === null || !point.isEqual(projection)) return null;

    const contact = midpoint(point, projection, this.#coordinateFactory);
    return new Segment(contact, contact, this.#coordinateFactory);
  }

  #overlapEndpoint(
    firstEndpoint: Coordinate,
    secondEndpoint: Coordinate,
    firstSegment: Segment,
    secondSegment: Segment,
    crossing: Coordinate | null,
  ): Coordinate | null {
    if (firstEndpoint.isEqual(secondEndpoint)) {
      return midpoint(firstEndpoint, secondEndpoint, this.#coordinateFactory);
    }

    const firstProjection = secondSegment.project(firstEndpoint);
    if (firstProjection !== null && firstEndpoint.isEqual(firstProjection)) {
      return midpoint(firstEndpoint, firstProjection, this.#coordinateFactory);
    }

    const secondProjection = firstSegment.project(secondEndpoint);
    if (secondProjection !== null && secondEndpoint.isEqual(secondProjection)) {
      return midpoint(secondEndpoint, secondProjection, this.#coordinateFactory);
    }

    if (crossing === null) return null;
    return this.#endpointAtTolerance(crossing, firstEndpoint, secondEndpoint);
  }

  #endpointAtTolerance(
    crossing: Coordinate,
    firstEndpoint: Coordinate,
    secondEndpoint: Coordinate,
  ): Coordinate {
    const crossingVector = toUnitVector(crossing.toPrimitive());
    const firstVector = toUnitVector(firstEndpoint.toPrimitive());
    const secondVector = toUnitVector(secondEndpoint.toPrimitive());
    const firstTangent = tangentFrom(crossingVector, firstVector);
    const secondTangent = tangentFrom(crossingVector, secondVector);
    const rayAngle = firstTangent === null || secondTangent === null
      ? 0
      : firstTangent.angularDistance(secondTangent);
    const firstAngle = crossingVector.angularDistance(firstVector);
    const secondAngle = crossingVector.angularDistance(secondVector);
    const radius = firstAngle > 0
      ? firstEndpoint.distance(crossing) / firstAngle
      : secondEndpoint.distance(crossing) / secondAngle;
    const tolerance = Math.min(
      firstEndpoint.getTolerance(),
      secondEndpoint.getTolerance(),
    );
    const sineOfHalfRayAngle = Math.sin(rayAngle / 2);
    const sineRatio = sineOfHalfRayAngle === 0
      ? Infinity
      : Math.sin(tolerance / (2 * radius)) / sineOfHalfRayAngle;
    const distanceToTolerance = sineRatio > 1
      ? Math.PI * radius
      : radius * Math.asin(sineRatio);
    const firstDistance = Math.min(
      distanceToTolerance,
      firstEndpoint.distance(crossing) / 2,
    );
    const secondDistance = Math.min(
      distanceToTolerance,
      secondEndpoint.distance(crossing) / 2,
    );
    const firstPoint = firstDistance === 0 || crossing.isEqual(firstEndpoint)
      ? crossing
      : crossing.toPointWithDistance(firstEndpoint, firstDistance);
    const secondPoint = secondDistance === 0 || crossing.isEqual(secondEndpoint)
      ? crossing
      : crossing.toPointWithDistance(secondEndpoint, secondDistance);
    return midpoint(firstPoint, secondPoint, this.#coordinateFactory);
  }

  #crossingPoint(other: Segment): Coordinate | null {
    const firstStart = toUnitVector(this.#start.toPrimitive());
    const firstEnd = toUnitVector(this.#end.toPrimitive());
    const secondStart = toUnitVector(other.#start.toPrimitive());
    const secondEnd = toUnitVector(other.#end.toPrimitive());
    const firstArc = new GreatCircleArc(firstStart, firstEnd);
    const secondArc = new GreatCircleArc(secondStart, secondEnd);
    const crossing = firstArc.intersectionPoints(secondArc)[0];
    if (crossing === undefined) return null;

    const endpointPairs: Array<[UnitVector3, Coordinate]> = [
      [firstStart, this.#start],
      [firstEnd, this.#end],
      [secondStart, other.#start],
      [secondEnd, other.#end],
    ];
    const matchingEndpoint = endpointPairs.find(([endpoint]) =>
      endpoint.angularDistance(crossing) <= 1e-12
    );
    if (matchingEndpoint !== undefined) return matchingEndpoint[1];

    const position = fromUnitVector(crossing);
    return this.#coordinateFactory.create(position.longitude, position.latitude);
  }

  #angleWith(other: Segment): number {
    const firstArc = new GreatCircleArc(
      toUnitVector(this.#start.toPrimitive()),
      toUnitVector(this.#end.toPrimitive()),
    );
    const secondArc = new GreatCircleArc(
      toUnitVector(other.#start.toPrimitive()),
      toUnitVector(other.#end.toPrimitive()),
    );
    return firstArc.angleTo(secondArc) * RAD_TO_DEG;
  }

  #allowedAngleWith(other: Segment): number {
    return Math.min(
      this.#start.getAngleTolerance(),
      other.#start.getAngleTolerance(),
    );
  }


}
