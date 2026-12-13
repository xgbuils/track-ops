import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { geographicDelta } from "../spheric-geometry/SphericalCoordinates.ts";
import type { ToleranceCorridorFactory } from "../spheric-geometry/ToleranceCorridorFactory.ts";
import { SegmentIntersection } from "./SegmentIntersection.ts";

type Point = { longitude: number; latitude: number };

export type SegmentConfig = {
  angleTolerance: number;
  coordinateFactory: CoordinateFactory;
  toleranceCorridorFactory: ToleranceCorridorFactory;
};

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
  #config: SegmentConfig;

  constructor(start: Coordinate, end: Coordinate, config: SegmentConfig) {
    this.#config = config;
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

  toPair(): [Coordinate, Coordinate] {
    return [this.#start, this.#end];
  }

  isDegenerated(): boolean {
    return this.#start.isEqual(this.#end);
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
    const result = new SegmentIntersection(
      this,
      other,
      this.#config,
    ).resolve();
    if (result === null) return null;

    return new Segment(result[0], result[1], this.#config);
  }
}
