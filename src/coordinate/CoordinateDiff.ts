import { CoordinateStep } from "./CoordinateStep.ts";
import { isFirstQuadrant } from "./isFirstQuadrant.ts";
import type { StepValue } from "./StepValue.ts";

export class CoordinateDiff {
  #longitudeDiff: number;
  #latitudeDiff: number;

  constructor(longitudeDiff: number, latitudeDiff: number) {
    this.#longitudeDiff = longitudeDiff;
    this.#latitudeDiff = latitudeDiff;
  }

  isFirstQuadrant() {
    return isFirstQuadrant(this.#longitudeDiff, this.#latitudeDiff);
  }

  toStep() {
    return new CoordinateStep(
      Math.sign(this.#longitudeDiff) as StepValue,
      Math.sign(this.#latitudeDiff) as StepValue,
    )
  }

  toSign(): StepValue {
    if (this.#longitudeDiff !== 0) {
      return Math.sign(this.#longitudeDiff) as StepValue;
    }
    return Math.sign(this.#latitudeDiff) as StepValue;
  }

  toPrimitive() {
    return {
      longitudeDiff: this.#longitudeDiff,
      latitudeDiff: this.#latitudeDiff,
    }
  }
}
