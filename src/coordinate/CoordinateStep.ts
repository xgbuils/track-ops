import { isFirstQuadrant } from "./isFirstQuadrant.ts";
import type { StepValue } from "./StepValue.ts";

const reverseMap: Record<StepValue, StepValue> = {
  1: -1,
  0: 0,
  [-1]: 1,
};

export class CoordinateStep {
  #longitude: StepValue;
  #latitude: StepValue;

  constructor(longitude: StepValue, latitude: StepValue) {
    this.#longitude = longitude;
    this.#latitude = latitude;
  }

  isEqual(step: CoordinateStep) {
    return this.#longitude === step.#longitude && this.#latitude === step.#latitude;
  }

  isParallel(step: CoordinateStep) {
    if (this.isMotionless() || step.isMotionless()) {
      return false;
    }

    return (
      this.#latitude * step.#longitude - this.#longitude * step.#latitude === 0
    );
  }

  isFirstQuadrantStep() {
    return isFirstQuadrant(this.#longitude, this.#latitude);
  }

  isMotionless(): boolean {
    return this.#latitude === 0 && this.#longitude === 0;
  }

  isNegative() {
    return this.#longitude < 0 || (this.#longitude === 0 && this.#latitude < 0);
  }

  toReversed() {
    return new CoordinateStep(
      reverseMap[this.#longitude],
      reverseMap[this.#latitude]
    )
  }

  toPrimitive() {
    return {
      longitude: this.#longitude,
      latitude: this.#latitude,
    };
  }

  add(step: CoordinateStep) {
    const longitude = this.#longitude + step.#longitude;
    const latitude = this.#latitude + step.#latitude;
    return new CoordinateStep(
      Math.sign(longitude) as StepValue,
      Math.sign(latitude) as StepValue
    )
  }
}
