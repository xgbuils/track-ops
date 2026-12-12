import { UnitVector3 } from "./UnitVector3.ts";
import type { Vector3 } from "./Vector3.ts";

const PARALLEL_NORMAL_TOLERANCE = Number.EPSILON * 8;

export class GreatCirclePlane {
  #normal: Vector3;
  #normalLength: number;

  constructor(normal: Vector3) {
    this.#normal = normal;
    this.#normalLength = normal.magnitude();
  }

  isDegenerate(): boolean {
    return this.#normalLength === 0;
  }

  unitNormal(): UnitVector3 {
    return UnitVector3.normalized(this.#normal);
  }

  angleTo(other: GreatCirclePlane): number {
    if (this.isDegenerate() || other.isDegenerate()) return Infinity;

    const cosine = Math.min(
      1,
      Math.abs(
        this.#normal.dot(other.#normal)
          / (this.#normalLength * other.#normalLength),
      ),
    );
    return Math.acos(cosine);
  }

  intersectionWith(other: GreatCirclePlane): Array<UnitVector3> {
    if (this.isDegenerate() || other.isDegenerate()) return [];

    const intersectionAxis = this.#normal.cross(other.#normal);
    if (
      intersectionAxis.magnitude()
        <= this.#normalLength * other.#normalLength * PARALLEL_NORMAL_TOLERANCE
    ) {
      return [];
    }

    const candidate = UnitVector3.normalized(intersectionAxis);
    return [candidate, candidate.opposite()];
  }
}
