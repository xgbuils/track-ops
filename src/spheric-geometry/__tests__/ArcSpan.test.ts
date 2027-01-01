import { describe, expect, it } from "vitest";
import { ArcSpan } from "../ArcSpan.ts";
import { GreatCircleArc } from "../GreatCircleArc.ts";
import { SphericalCoordinates } from "../SphericalCoordinates.ts";

describe("ArcSpan", () => {
  const crossing = SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 });
  const arc = new GreatCircleArc(
    crossing,
    SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
  );

  it("builds an angular interval from an arc and a crossing point", () => {
    const span = ArcSpan.fromArc(arc, crossing);

    expect(span).not.toBeNull();
    expect(SphericalCoordinates.fromUnitVector(span!.startPoint()).longitude).toBeCloseTo(0, 12);
    expect(SphericalCoordinates.fromUnitVector(span!.endPoint()).longitude).toBeCloseTo(90, 12);
  });

  it("clips the interval to the requested angular bounds", () => {
    const span = ArcSpan.fromArc(arc, crossing)!;

    const clipped = span.clip(0, Math.PI / 4);

    expect(clipped).not.toBeNull();
    expect(SphericalCoordinates.fromUnitVector(clipped!.startPoint()).longitude).toBeCloseTo(0, 12);
    expect(SphericalCoordinates.fromUnitVector(clipped!.endPoint()).longitude).toBeCloseTo(45, 12);
  });

  it("returns null when the requested bounds do not intersect the interval", () => {
    const span = ArcSpan.fromArc(arc, crossing)!;

    expect(span.clip(Math.PI / 2 + 0.1, Math.PI)).toBeNull();
  });
});
