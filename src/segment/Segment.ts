import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { Angle } from "../spheric-geometry/Angle.ts";
import { ArcSpan } from "../spheric-geometry/ArcSpan.ts";
import type { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import { geographicDelta } from "../spheric-geometry/SphericalCoordinates.ts";
import { ToleranceCorridor } from "../spheric-geometry/ToleranceCorridor.ts";
import type { UnitVector3 } from "../spheric-geometry/UnitVector3.ts";

type Point = { longitude: number; latitude: number };

function shouldReverse(start: Point, end: Point): boolean {
  const delta =
    geographicDelta(start, end);
  return (
    delta.longitude < 0 ||
    (delta.longitude === 0 && delta.latitude < 0)
  );
}

export class Segment {
  #start: Coordinate;
  #end: Coordinate;
  #radius: number;
  #tolerance: number;
  #angleTolerance: number;
  #coordinateFactory: CoordinateFactory;

  constructor(
    start: Coordinate,
    end: Coordinate,
    radius: number,
    tolerance: number,
    angleTolerance: number,
    coordinateFactory: CoordinateFactory,
  ) {
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#angleTolerance = angleTolerance;
    this.#coordinateFactory = coordinateFactory;
    if (shouldReverse(start.toPrimitive(), end.toPrimitive())) {
      this.#start = end;
      this.#end = start;
    } else {
      this.#start = start;
      this.#end = end;
    }
  }

  toPrimitive(): [
    { longitude: number; latitude: number },
    { longitude: number; latitude: number },
  ] {
    return [this.#start.toPrimitive(), this.#end.toPrimitive()];
  }

  first(): Coordinate {
    return this.#start;
  }

  last(): Coordinate {
    return this.#end;
  }

  isDegenerated(): boolean {
    return this.#start.isEqual(this.#end);
  }

  #project(coordinate: Coordinate): Coordinate | null {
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

    const firstArc = this.#arc();
    const secondArc = other.#arc();
    if (Angle.toDegrees(firstArc.angleTo(secondArc)) > this.#allowedAngleWith(other)) {
      return this.#pointIntersection(other, firstArc, secondArc);
    }

    const start = this.#projectedOverlapEndpoint(
      this.#start, other.#start, this, other,
    );
    if (start === null) {
      return this.#toleranceOverlap(other, firstArc, secondArc)
        ?? this.#nearEndpointContact(other);
    }

    const end = this.#projectedOverlapEndpoint(
      this.#end, other.#end, this, other,
    );
    if (end === null) {
      return this.#toleranceOverlap(other, firstArc, secondArc)
        ?? this.#nearEndpointContact(other);
    }

    return this.#createSegment(start, end);
  }

  #arc(): GreatCircleArc {
    return this.#start.arcWith(this.#end);
  }

  #createSegment(start: Coordinate, end: Coordinate): Segment {
    return new Segment(
      start,
      end,
      this.#radius,
      this.#tolerance,
      this.#angleTolerance,
      this.#coordinateFactory,
    );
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
      const contact = first.midpointWith(second);
      return this.#createSegment(contact, contact);
    }
    return null;
  }

  #degenerateIntersection(other: Segment): Segment | null {
    const point = this.isDegenerated() ? this.#start : other.#start;
    const target = this.isDegenerated() ? other : this;
    const projection = target.#project(point);
    if (projection === null || !point.isEqual(projection)) return null;

    const contact = point.midpointWith(projection);
    return this.#createSegment(contact, contact);
  }

  #projectedOverlapEndpoint(
    firstEndpoint: Coordinate,
    secondEndpoint: Coordinate,
    firstSegment: Segment,
    secondSegment: Segment,
  ): Coordinate | null {
    if (firstEndpoint.isEqual(secondEndpoint)) {
      return firstEndpoint.midpointWith(secondEndpoint);
    }

    const firstProjection = secondSegment.#project(firstEndpoint);
    if (firstProjection !== null && firstEndpoint.isEqual(firstProjection)) {
      return firstEndpoint.midpointWith(firstProjection);
    }

    const secondProjection = firstSegment.#project(secondEndpoint);
    if (secondProjection !== null && secondEndpoint.isEqual(secondProjection)) {
      return secondEndpoint.midpointWith(secondProjection);
    }

    return null;
  }

  #toleranceOverlap(
    other: Segment,
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
  ): Segment | null {
    const tolerance = Math.min(this.#tolerance, other.#tolerance);
    const corridor = new ToleranceCorridor(
      firstArc,
      secondArc,
      tolerance / this.#radius,
    );

    for (const crossing of firstArc.planeIntersections(secondArc)) {
      const firstSpan = ArcSpan.fromArc(firstArc, crossing);
      const secondSpan = ArcSpan.fromArc(secondArc, crossing);
      if (firstSpan === null || secondSpan === null) continue;

      const overlap = corridor.overlap(firstSpan, secondSpan);
      if (overlap === null) continue;

      const start = this.#coordinateFactory
        .createFromUnitVector(overlap.first.startPoint())
        .midpointWith(
          this.#coordinateFactory.createFromUnitVector(
            overlap.second.startPoint(),
          ),
        );
      const end = this.#coordinateFactory
        .createFromUnitVector(overlap.first.endPoint())
        .midpointWith(
          this.#coordinateFactory.createFromUnitVector(
            overlap.second.endPoint(),
          ),
        );

      return this.#createSegment(start, end);
    }

    return null;
  }

  #pointIntersection(
    other: Segment,
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
  ): Segment | null {
    const crossing = firstArc.planeIntersections(secondArc)
      .find((point) => firstArc.contains(point) && secondArc.contains(point));
    if (crossing === undefined) return null;

    const coordinate = this.#coordinateForCrossing(
      other,
      firstArc,
      secondArc,
      crossing,
    );
    return this.#createSegment(coordinate, coordinate);
  }

  #coordinateForCrossing(
    other: Segment,
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
    crossing: UnitVector3,
  ): Coordinate {
    const [firstStart, firstEnd] = firstArc.endpoints();
    const [secondStart, secondEnd] = secondArc.endpoints();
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

    return this.#coordinateFactory.createFromUnitVector(crossing);
  }

  #allowedAngleWith(other: Segment): number {
    return Math.min(this.#angleTolerance, other.#angleTolerance);
  }
}
