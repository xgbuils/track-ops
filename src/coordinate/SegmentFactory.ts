import type { Coordinate } from "./Coordinate.ts";
import type { CoordinateFactory } from "./CoordinateFactory.ts";
import { Segment } from "./Segment.ts";

export class SegmentFactory {
  #coordinateFactory: CoordinateFactory;

  constructor(coordinateFactory: CoordinateFactory) {
    this.#coordinateFactory = coordinateFactory;
  }

  create(start: Coordinate, end: Coordinate): Segment {
    return new Segment(start, end, this.#coordinateFactory);
  }
}
