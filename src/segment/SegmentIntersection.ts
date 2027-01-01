import type { Coordinate } from "../coordinate/Coordinate.ts";
import { Angle } from "../spheric-geometry/Angle.ts";
import { GreatCircleArc } from "../spheric-geometry/GreatCircleArc.ts";
import type { UnitVector3 } from "../spheric-geometry/UnitVector3.ts";
import type { Segment, SegmentConfig } from "./Segment.ts";
import { SegmentSharedArc } from "./SegmentSharedArc.ts";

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
      > this.#config.angleTolerance
    ) {
      return this.#pointIntersection();
    }

    return new SegmentSharedArc(
      this.#first,
      this.#second,
      this.#firstArc,
      this.#secondArc,
      this.#config,
    ).resolve();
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
}
