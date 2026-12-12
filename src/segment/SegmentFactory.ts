import type { Coordinate } from "../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { Segment } from "./Segment.ts";

export class SegmentFactory {
  #radius: number;
  #tolerance: number;
  #angleTolerance: number;
  #coordinateFactory: CoordinateFactory;

  constructor(radius: number, tolerance: number, angleTolerance: number) {
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#angleTolerance = angleTolerance;
    this.#coordinateFactory = new CoordinateFactory(
      radius,
      tolerance,
      angleTolerance,
    );
  }

  create(start: Coordinate, end: Coordinate): Segment {
    return new Segment(
      start,
      end,
      {
        radius: this.#radius,
        tolerance: this.#tolerance,
        angleTolerance: this.#angleTolerance,
        coordinateFactory: this.#coordinateFactory,
      },
    );
  }
}
