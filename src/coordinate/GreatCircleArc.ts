import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";

const ARC_MEMBERSHIP_TOLERANCE = 1e-12;
const PARALLEL_NORMAL_TOLERANCE = Number.EPSILON * 8;

export class GreatCircleArc {
  #start: UnitVector3;
  #end: UnitVector3;

  constructor(start: UnitVector3, end: UnitVector3) {
    this.#start = start;
    this.#end = end;
  }

  project(point: UnitVector3, angularTolerance: number): UnitVector3 | null {
    const normal = this.#start.cross(this.#end);
    const normalLength = normal.magnitude();
    const arcAngle = this.#start.angularDistance(this.#end);

    if (normalLength === 0) {
      return this.#start.dot(this.#end) > 0 ? this.#start : null;
    }
    if (arcAngle <= angularTolerance) return this.#start;
    if (Math.PI - arcAngle <= angularTolerance) return null;

    const unitNormal = UnitVector3.normalized(normal);
    const normalComponent = point.dot(unitNormal);
    const pointPosition = point.toPrimitive();
    const normalPosition = unitNormal.toPrimitive();
    const projectedVector = new Vector3(
      pointPosition.x - normalComponent * normalPosition.x,
      pointPosition.y - normalComponent * normalPosition.y,
      pointPosition.z - normalComponent * normalPosition.z,
    );
    const projectedLength = projectedVector.magnitude();
    const angleFromAmbiguousPole = Math.atan2(
      projectedLength,
      Math.abs(normalComponent),
    );
    if (angleFromAmbiguousPole <= angularTolerance) return null;

    const projection = UnitVector3.normalized(projectedVector);
    const startToProjectionAngle = this.#start.angularDistance(projection);
    const projectionToEndAngle = projection.angularDistance(this.#end);
    if (startToProjectionAngle + projectionToEndAngle - arcAngle > angularTolerance) {
      return null;
    }
    if (startToProjectionAngle <= angularTolerance) return this.#start;
    if (projectionToEndAngle <= angularTolerance) return this.#end;
    return projection;
  }

  midpoint(): UnitVector3 | null {
    const midpoint = this.#start.add(this.#end);
    if (midpoint.magnitude() === 0) return null;
    return UnitVector3.normalized(midpoint);
  }

  angleTo(other: GreatCircleArc): number {
    const firstNormal = this.#start.cross(this.#end);
    const secondNormal = other.#start.cross(other.#end);
    const firstLength = firstNormal.magnitude();
    const secondLength = secondNormal.magnitude();
    if (firstLength === 0 || secondLength === 0) return Infinity;

    const cosine = Math.min(
      1,
      Math.abs(firstNormal.dot(secondNormal) / (firstLength * secondLength)),
    );
    return Math.acos(cosine);
  }

  angularTravelUntilSeparation(
    other: GreatCircleArc,
    separationAngle: number,
  ): number | null {
    if (
      !Number.isFinite(separationAngle)
      || separationAngle < 0
      || separationAngle > Math.PI
    ) {
      throw new RangeError("Separation angle must be between 0 and pi radians.");
    }
    if (this.#start.angularDistance(other.#start) > ARC_MEMBERSHIP_TOLERANCE) {
      return null;
    }

    const firstTangent = this.#tangentAtStart();
    const secondTangent = other.#tangentAtStart();
    if (firstTangent === null || secondTangent === null) return null;

    const rayAngle = firstTangent.angularDistance(secondTangent);
    const sineOfHalfRayAngle = Math.sin(rayAngle / 2);
    if (sineOfHalfRayAngle === 0) {
      return separationAngle === 0 ? 0 : null;
    }

    const sineRatio = Math.sin(separationAngle / 2) / sineOfHalfRayAngle;
    if (sineRatio > 1) return null;
    return Math.asin(Math.max(0, sineRatio));
  }

  intersectionPoints(other: GreatCircleArc): Array<UnitVector3> {
    const firstNormal = this.#start.cross(this.#end);
    const secondNormal = other.#start.cross(other.#end);
    const firstLength = firstNormal.magnitude();
    const secondLength = secondNormal.magnitude();
    if (firstLength === 0 || secondLength === 0) return [];

    const intersectionAxis = firstNormal.cross(secondNormal);
    if (
      intersectionAxis.magnitude()
        <= firstLength * secondLength * PARALLEL_NORMAL_TOLERANCE
    ) {
      return [];
    }

    const candidate = UnitVector3.normalized(intersectionAxis);
    const candidates = [
      candidate,
      new UnitVector3(-candidate.toPrimitive().x, -candidate.toPrimitive().y, -candidate.toPrimitive().z),
    ];
    return candidates.filter(
      (point) => this.#contains(point) && other.#contains(point),
    );
  }

  #contains(point: UnitVector3): boolean {
    const arcAngle = this.#start.angularDistance(this.#end);
    if (Math.PI - arcAngle <= ARC_MEMBERSHIP_TOLERANCE) return false;

    const pathAngle = this.#start.angularDistance(point)
      + point.angularDistance(this.#end);
    return pathAngle - arcAngle <= ARC_MEMBERSHIP_TOLERANCE;
  }

  #tangentAtStart(): UnitVector3 | null {
    const startPosition = this.#start.toPrimitive();
    const endPosition = this.#end.toPrimitive();
    const projection = this.#start.dot(this.#end);
    const tangent = new Vector3(
      endPosition.x - startPosition.x * projection,
      endPosition.y - startPosition.y * projection,
      endPosition.z - startPosition.z * projection,
    );
    return tangent.magnitude() === 0 ? null : UnitVector3.normalized(tangent);
  }
}
