import type { Coordinate } from "../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { ToleranceCorridorFactory } from "../spheric-geometry/ToleranceCorridorFactory.ts";
import { Segment } from "./Segment.ts";

export class SegmentFactory {
  #angleTolerance: number;
  #coordinateFactory: CoordinateFactory;
  #toleranceCorridorFactory: ToleranceCorridorFactory;

  constructor(radius: number, tolerance: number, angleTolerance: number) {
    this.#angleTolerance = angleTolerance;
    this.#coordinateFactory = new CoordinateFactory(
      radius,
      tolerance,
      angleTolerance,
    );
    this.#toleranceCorridorFactory = new ToleranceCorridorFactory(
      radius,
      tolerance,
    );
  }

  create(start: Coordinate, end: Coordinate): Segment {
    return new Segment(
      start,
      end,
      {
        angleTolerance: this.#angleTolerance,
        coordinateFactory: this.#coordinateFactory,
        toleranceCorridorFactory: this.#toleranceCorridorFactory,
      },
    );
  }
}
