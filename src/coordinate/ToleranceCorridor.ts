import type { ArcSpan } from "./ArcSpan.ts";
import type { GreatCircleArc } from "./GreatCircleArc.ts";

export class ToleranceCorridor {
  #firstArc: GreatCircleArc;
  #secondArc: GreatCircleArc;
  #separationAngle: number;

  constructor(
    firstArc: GreatCircleArc,
    secondArc: GreatCircleArc,
    separationAngle: number,
  ) {
    if (
      !Number.isFinite(separationAngle)
      || separationAngle < 0
      || separationAngle > Math.PI
    ) {
      throw new RangeError("Separation angle must be between 0 and pi radians.");
    }
    this.#firstArc = firstArc;
    this.#secondArc = secondArc;
    this.#separationAngle = separationAngle;
  }

  #angularTravel(): number | null {
    const rayAngle = this.#firstArc.angleTo(this.#secondArc);
    if (!Number.isFinite(rayAngle)) return null;
    if (rayAngle === 0) return this.#separationAngle === 0 ? 0 : null;

    const sineRatio = Math.sin(this.#separationAngle / 2)
      / Math.sin(rayAngle / 2);
    if (sineRatio > 1) return null;
    return Math.asin(Math.max(0, sineRatio));
  }

  overlap(
    first: ArcSpan,
    second: ArcSpan,
  ): { first: ArcSpan; second: ArcSpan } | null {
    const travel = this.#angularTravel();
    if (travel === null) return null;

    const firstClipped = first.clip(-travel, travel);
    let secondClipped = second.clip(-travel, travel);
    if (firstClipped === null || secondClipped === null) return null;

    if (firstClipped.tangent().dot(secondClipped.tangent()) < 0) {
      secondClipped = secondClipped.opposite();
    }

    return { first: firstClipped, second: secondClipped };
  }
}
