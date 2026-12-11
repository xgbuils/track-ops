import type { GreatCircleArc } from "./GreatCircleArc.ts";
import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";

export class ArcSpan {
  #crossing: UnitVector3;
  #tangent: UnitVector3;
  #startAngle: number;
  #endAngle: number;

  private constructor(
    crossing: UnitVector3,
    tangent: UnitVector3,
    startAngle: number,
    endAngle: number,
  ) {
    this.#crossing = crossing;
    this.#tangent = tangent;
    this.#startAngle = startAngle;
    this.#endAngle = endAngle;
  }

  static fromArc(
    arc: GreatCircleArc,
    crossing: UnitVector3,
  ): ArcSpan | null {
    const [start, end] = arc.endpoints();
    const normal = start.cross(end);
    const normalLength = normal.magnitude();
    if (normalLength === 0) return null;

    const signedAngle = (point: UnitVector3): number => {
      const cross = crossing.cross(point);
      const sine = cross.dot(normal) / normalLength;
      const cosine = crossing.dot(point);
      return Math.atan2(sine, cosine);
    };

    const startAngle = signedAngle(start);
    const endAngle = signedAngle(end);
    const delta = Math.atan2(
      Math.sin(endAngle - startAngle),
      Math.cos(endAngle - startAngle),
    );
    const spanStart = delta >= 0 ? startAngle : endAngle;
    const spanEnd = delta >= 0 ? startAngle + delta : endAngle - delta;
    const tangent = UnitVector3.normalized(normal.cross(crossing));

    return new ArcSpan(crossing, tangent, spanStart, spanEnd);
  }

  clip(minAngle: number, maxAngle: number): ArcSpan | null {
    const startAngle = Math.max(this.#startAngle, minAngle);
    const endAngle = Math.min(this.#endAngle, maxAngle);
    if (startAngle > endAngle) return null;

    return new ArcSpan(
      this.#crossing,
      this.#tangent,
      startAngle,
      endAngle,
    );
  }

  opposite(): ArcSpan {
    return new ArcSpan(
      this.#crossing,
      this.#tangent.opposite(),
      -this.#endAngle,
      -this.#startAngle,
    );
  }

  tangent(): UnitVector3 {
    return this.#tangent;
  }

  startPoint(): UnitVector3 {
    return this.#pointAt(this.#startAngle);
  }

  endPoint(): UnitVector3 {
    return this.#pointAt(this.#endAngle);
  }

  #pointAt(angle: number): UnitVector3 {
    const crossing = this.#crossing.toPrimitive();
    const tangent = this.#tangent.toPrimitive();
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);

    return UnitVector3.normalized(new Vector3(
      crossing.x * cosine + tangent.x * sine,
      crossing.y * cosine + tangent.y * sine,
      crossing.z * cosine + tangent.z * sine,
    ));
  }
}
