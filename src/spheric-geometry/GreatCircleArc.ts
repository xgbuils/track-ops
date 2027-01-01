import { GreatCirclePlane } from "./GreatCirclePlane.ts";
import { SphericalCoordinates, type GeographicPosition } from "./SphericalCoordinates.ts";
import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";

const ARC_MEMBERSHIP_TOLERANCE = 1e-12;

export class GreatCircleArc {
  #start: UnitVector3;
  #end: UnitVector3;

  constructor(start: UnitVector3, end: UnitVector3) {
    this.#start = start;
    this.#end = end;
  }

  static fromPositions(
    start: GeographicPosition,
    end: GeographicPosition,
  ): GreatCircleArc {
    return new GreatCircleArc(
      SphericalCoordinates.toUnitVector(start),
      SphericalCoordinates.toUnitVector(end),
    );
  }

  endpoints(): [UnitVector3, UnitVector3] {
    return [this.#start, this.#end];
  }

  #angularLength(): number {
    return this.#start.angularDistance(this.#end);
  }

  project(point: UnitVector3, angularTolerance: number): UnitVector3 | null {
    const plane = this.#plane();
    const arcAngle = this.#angularLength();

    if (plane.isDegenerate()) {
      return this.#start.dot(this.#end) > 0 ? this.#start : null;
    }
    if (arcAngle <= angularTolerance) return this.#start;
    if (Math.PI - arcAngle <= angularTolerance) return null;

    const unitNormal = plane.unitNormal();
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

  #plane(): GreatCirclePlane {
    return new GreatCirclePlane(this.#start.cross(this.#end));
  }

  angleTo(other: GreatCircleArc): number {
    return this.#plane().angleTo(other.#plane());
  }

  planeIntersections(other: GreatCircleArc): Array<UnitVector3> {
    return this.#plane().intersectionWith(other.#plane());
  }

  contains(point: UnitVector3): boolean {
    const arcAngle = this.#angularLength();
    if (Math.PI - arcAngle <= ARC_MEMBERSHIP_TOLERANCE) return false;

    const pathAngle = this.#start.angularDistance(point)
      + point.angularDistance(this.#end);
    return pathAngle - arcAngle <= ARC_MEMBERSHIP_TOLERANCE;
  }

}
