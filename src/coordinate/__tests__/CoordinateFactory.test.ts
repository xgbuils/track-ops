import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../CoordinateFactory.ts";
import { SphericalCoordinates } from "../../spheric-geometry/SphericalCoordinates.ts";

describe("CoordinateFactory", () => {
  it("creates coordinates configured with the factory radius and tolerance", () => {
    const factory = new CoordinateFactory(6371000, 50);
    const coord = factory.create(2.1734, 41.3851);

    expect(coord.toPrimitive()).toEqual({
      longitude: 2.1734,
      latitude: 41.3851,
    });
    expect(coord.toString()).toBe("(2.1734, 41.3851)");
    expect(coord.isEqual(factory.create(2.1734, 41.3851))).toBe(true);
  });

  it("creates coordinates from a unit vector preserving factory settings", () => {
    const factory = new CoordinateFactory(6371000, 50);
    const coord = factory.createFromUnitVector(
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(coord.toPrimitive().longitude).toBeCloseTo(90, 12);
    expect(coord.toPrimitive().latitude).toBeCloseTo(0, 12);
  });
});
