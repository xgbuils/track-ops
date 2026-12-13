import type { Coordinate } from "../coordinate/Coordinate.ts";
import { Angle } from "../spheric-geometry/Angle.ts";
import { ArcSpan } from "../spheric-geometry/ArcSpan.ts";
import { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import type { UnitVector3 } from "../spheric-geometry/UnitVector3.ts";
import type { Segment, SegmentConfig } from "./Segment.ts";

function projectedOverlapEndpoint(
  firstEndpoint: Coordinate,
  secondEndpoint: Coordinate,
  firstSegment: Segment,
  secondSegment: Segment,
): Coordinate | null {
  if (firstEndpoint.isEqual(secondEndpoint)) {
    return firstEndpoint.midpointWith(secondEndpoint);
  }

  const firstContact = projectedContact(
    firstEndpoint,
    secondSegment.project(firstEndpoint),
  );
  if (firstContact !== null) return firstContact;

  return projectedContact(
    secondEndpoint,
    firstSegment.project(secondEndpoint),
  );
}

function projectedContact(
  endpoint: Coordinate,
  projection: Coordinate | null,
): Coordinate | null {
  if (projection !== null && endpoint.isEqual(projection)) {
    return endpoint.midpointWith(projection);
  }
  return null;
}

export class SegmentIntersection {
  #first: Segment;
  #second: Segment;
  #firstArc: GreatCircleArc;
  #secondArc: GreatCircleArc;
  #config: SegmentConfig;

  constructor(
    first: Segment,
    second: Segment,
    config: SegmentConfig,
  ) {
    this.#first = first;
    this.#second = second;
    this.#config = config;
    const [firstStart, firstEnd] = first.toPair();
    const [secondStart, secondEnd] = second.toPair();
    this.#firstArc = GreatCircleArc.fromPositions(
      firstStart.toPrimitive(),
      firstEnd.toPrimitive(),
    );
    this.#secondArc = GreatCircleArc.fromPositions(
      secondStart.toPrimitive(),
      secondEnd.toPrimitive(),
    );
  }

  resolve(): [Coordinate, Coordinate] | null {
    if (
      this.#first.isDegenerated()
      || this.#second.isDegenerated()
    ) {
      return this.#degenerateContact();
    }

    return this.#arcIntersection();
  }

  #arcIntersection(): [Coordinate, Coordinate] | null {
    if (
      Angle.toDegrees(this.#firstArc.angleTo(this.#secondArc))
      > this.#allowedAngle()
    ) {
      return this.#pointIntersection();
    }

    return this.#overlapIntersection();
  }

  #overlapIntersection(): [Coordinate, Coordinate] | null {
    const [firstStart, firstEnd] = this.#first.toPair();
    const [secondStart, secondEnd] = this.#second.toPair();
    const start = projectedOverlapEndpoint(
      firstStart,
      secondStart,
      this.#first,
      this.#second,
    );
    const end = projectedOverlapEndpoint(
      firstEnd,
      secondEnd,
      this.#first,
      this.#second,
    );
    if (start === null || end === null) {
      return this.#toleranceOverlap() ?? this.#nearEndpointContact();
    }

    return [start, end];
  }

  #pointIntersection(): [Coordinate, Coordinate] | null {
    const crossing = this.#firstArc.planeIntersections(this.#secondArc)
      .find((point) =>
        this.#firstArc.contains(point) && this.#secondArc.contains(point)
      );
    if (crossing === undefined) return null;

    const coordinate = this.#coordinateForCrossing(crossing);
    return [coordinate, coordinate];
  }

  #toleranceOverlap(): [Coordinate, Coordinate] | null {
    const corridor = this.#config.toleranceCorridorFactory.create(
      this.#firstArc,
      this.#secondArc,
    );

    for (const crossing of this.#firstArc.planeIntersections(this.#secondArc)) {
      const firstSpan = ArcSpan.fromArc(this.#firstArc, crossing);
      const secondSpan = ArcSpan.fromArc(this.#secondArc, crossing);
      if (firstSpan === null || secondSpan === null) continue;

      const overlap = corridor.overlap(firstSpan, secondSpan);
      if (overlap === null) continue;

      const coordinateFactory = this.#config.coordinateFactory;
      const start = coordinateFactory
        .createFromUnitVector(overlap.first.startPoint())
        .midpointWith(
          coordinateFactory.createFromUnitVector(
            overlap.second.startPoint(),
          ),
        );
      const end = coordinateFactory
        .createFromUnitVector(overlap.first.endPoint())
        .midpointWith(
          coordinateFactory.createFromUnitVector(
            overlap.second.endPoint(),
          ),
        );

      return [start, end];
    }

    return null;
  }

  #nearEndpointContact(): [Coordinate, Coordinate] | null {
    const [firstStart, firstEnd] = this.#first.toPair();
    const [secondStart, secondEnd] = this.#second.toPair();
    const endpoints = [
      [firstStart, secondStart],
      [firstStart, secondEnd],
      [firstEnd, secondStart],
      [firstEnd, secondEnd],
    ] as const;
    for (const [first, second] of endpoints) {
      if (!first.isEqual(second)) continue;
      const contact = first.midpointWith(second);
      return [contact, contact];
    }
    return null;
  }

  #degenerateContact(): [Coordinate, Coordinate] | null {
    const [firstStart] = this.#first.toPair();
    const [secondStart] = this.#second.toPair();
    const point = this.#first.isDegenerated() ? firstStart : secondStart;
    const target = this.#first.isDegenerated()
      ? this.#second
      : this.#first;
    const projection = target.project(point);
    if (projection === null || !point.isEqual(projection)) return null;

    const contact = point.midpointWith(projection);
    return [contact, contact];
  }

  #coordinateForCrossing(crossing: UnitVector3): Coordinate {
    const [firstStart, firstEnd] = this.#firstArc.endpoints();
    const [secondStart, secondEnd] = this.#secondArc.endpoints();
    const [firstSegmentStart, firstSegmentEnd] = this.#first.toPair();
    const [secondSegmentStart, secondSegmentEnd] = this.#second.toPair();
    const endpointPairs: Array<[UnitVector3, Coordinate]> = [
      [firstStart, firstSegmentStart],
      [firstEnd, firstSegmentEnd],
      [secondStart, secondSegmentStart],
      [secondEnd, secondSegmentEnd],
    ];
    const matchingEndpoint = endpointPairs.find(([endpoint]) =>
      endpoint.angularDistance(crossing) <= 1e-12
    );
    if (matchingEndpoint !== undefined) return matchingEndpoint[1];

    return this.#config.coordinateFactory.createFromUnitVector(crossing);
  }

  #allowedAngle(): number {
    return this.#config.angleTolerance;
  }
}
