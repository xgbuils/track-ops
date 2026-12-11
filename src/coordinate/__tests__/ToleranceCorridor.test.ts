import { describe, expect, it } from "vitest";
import { ArcSpan } from "../ArcSpan.ts";
import { GreatCircleArc } from "../GreatCircleArc.ts";
import { toUnitVector } from "../SphericalCoordinates.ts";
import { ToleranceCorridor } from "../ToleranceCorridor.ts";

describe("ToleranceCorridor", () => {
  it("returns null when the rays cannot reach the separation", () => {
    const crossing = toUnitVector({ longitude: 0, latitude: 0 });
    const first = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const sameRay = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 45, latitude: 0 }),
    );

    expect(
      new ToleranceCorridor(first, sameRay, 0.001).overlap(
        ArcSpan.fromArc(first, crossing)!,
        ArcSpan.fromArc(sameRay, crossing)!,
      ),
    ).toBeNull();
  });

  it("clips two spans to the tolerance corridor", () => {
    const crossing = toUnitVector({ longitude: 0, latitude: 0 });
    const equator = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 0, latitude: 90 }),
    );
    const corridor = new ToleranceCorridor(equator, meridian, 0.001);

    const overlap = corridor.overlap(
      ArcSpan.fromArc(equator, crossing)!,
      ArcSpan.fromArc(meridian, crossing)!,
    );

    expect(overlap).not.toBeNull();
    expect(
      overlap!.first.startPoint().angularDistance(
        overlap!.second.startPoint(),
      ),
    ).toBeCloseTo(0, 12);
    expect(
      overlap!.first.endPoint().angularDistance(
        overlap!.second.endPoint(),
      ),
    ).toBeCloseTo(0.001, 12);
  });
});
