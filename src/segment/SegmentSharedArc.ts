import type { Coordinate } from "../coordinate/Coordinate.ts";
import { ArcSpan } from "../spheric-geometry/ArcSpan.ts";
import type { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import type { Segment, SegmentConfig } from "./Segment.ts";

/**
 * Resolves the arc that two segments share when their great circles are
 * coincident or nearly coincident (within the configured angular tolerance).
 */
export class SegmentSharedArc {
  #first: Segment;
  #second: Segment;
  #firstArc: GreatCircleArc;
  #secondArc: GreatCircleArc;
  #config: SegmentConfig;

  constructor(
    first: Segment,
    second: Segment,
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
    config: SegmentConfig,
  ) {
    this.#first = first;
    this.#second = second;
    this.#firstArc = firstArc;
    this.#secondArc = secondArc;
    this.#config = config;
  }

  resolve(): [Coordinate, Coordinate] | null {
    const [firstStart, firstEnd] = this.#first.toPair();
    const [secondStart, secondEnd] = this.#second.toPair();
    const start = this.#projectedOverlapEndpoint(
      firstStart,
      secondStart,
    );
    const end = this.#projectedOverlapEndpoint(
      firstEnd,
      secondEnd,
    );
    if (start === null || end === null) {
      return this.#toleranceOverlap() ?? this.#nearEndpointContact();
    }

    return [start, end];
  }

  #projectedOverlapEndpoint(
    firstEndpoint: Coordinate,
    secondEndpoint: Coordinate,
  ): Coordinate | null {
    if (firstEndpoint.isEqual(secondEndpoint)) {
      return firstEndpoint.midpointWith(secondEndpoint);
    }

    const firstProjection = this.#second.project(firstEndpoint);
    if (firstProjection !== null && firstEndpoint.isEqual(firstProjection)) {
      return firstEndpoint.midpointWith(firstProjection);
    }

    const secondProjection = this.#first.project(secondEndpoint);
    if (secondProjection !== null && secondEndpoint.isEqual(secondProjection)) {
      return secondEndpoint.midpointWith(secondProjection);
    }

    return null;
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

      const overlap = corridor.resolve(firstSpan, secondSpan);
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
}
