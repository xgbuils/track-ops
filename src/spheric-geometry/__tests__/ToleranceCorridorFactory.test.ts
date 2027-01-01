import { describe, expect, it } from "vitest";
import { ArcSpan } from "../ArcSpan.ts";
import { GreatCircleArc } from "../GreatCircleArc.ts";
import { SphericalCoordinates } from "../SphericalCoordinates.ts";
import { ToleranceCorridorFactory } from "../ToleranceCorridorFactory.ts";

describe("ToleranceCorridorFactory", () => {
  it("creates a corridor with the configured separation angle", () => {
    const factory = new ToleranceCorridorFactory(6_371_000, 1);
    const crossing = SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 });
    const equator = new GreatCircleArc(
      crossing,
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      crossing,
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 90 }),
    );

    const overlap = factory.create(equator, meridian).resolve(
      ArcSpan.fromArc(equator, crossing)!,
      ArcSpan.fromArc(meridian, crossing)!,
    );

    expect(overlap).not.toBeNull();
    expect(
      overlap!.first.endPoint().angularDistance(
        overlap!.second.endPoint(),
      ),
    ).toBeCloseTo(1 / 6_371_000, 12);
  });
});
