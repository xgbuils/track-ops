import { Vector3 } from "./Vector3.ts";

const UNIT_LENGTH_TOLERANCE = Number.EPSILON * 4;

export class UnitVector3 extends Vector3 {
  constructor(x: number, y: number, z: number) {
    super(x, y, z);
    if (
      !Number.isFinite(x)
      || !Number.isFinite(y)
      || !Number.isFinite(z)
      || Math.abs(this.magnitude() - 1) > UNIT_LENGTH_TOLERANCE
    ) {
      throw new RangeError("A unit vector must have a magnitude of 1.");
    }
  }

  static normalized(vector: Vector3): UnitVector3 {
    const { x, y, z } = vector.toPrimitive();
    const magnitude = vector.magnitude();
    if (magnitude === 0) {
      throw new RangeError("Cannot normalize a zero vector.");
    }

    return new UnitVector3(
      x / magnitude,
      y / magnitude,
      z / magnitude,
    );
  }

  opposite(): UnitVector3 {
    const { x, y, z } = this.toPrimitive();
    return new UnitVector3(-x, -y, -z);
  }

  angularDistance(vector: UnitVector3): number {
    return Math.atan2(this.cross(vector).magnitude(), this.dot(vector));
  }
}
