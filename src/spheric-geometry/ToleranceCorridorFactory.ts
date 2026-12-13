import type { GreatCircleArc } from "./GreatCircleArc.ts";
import { ToleranceCorridor } from "./ToleranceCorridor.ts";

export class ToleranceCorridorFactory {
  #radius: number;
  #tolerance: number;

  constructor(radius: number, tolerance: number) {
    this.#radius = radius;
    this.#tolerance = tolerance;
  }

  create(
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
  ): ToleranceCorridor {
    return new ToleranceCorridor(
      firstArc,
      secondArc,
      this.#tolerance / this.#radius,
    );
  }
}
