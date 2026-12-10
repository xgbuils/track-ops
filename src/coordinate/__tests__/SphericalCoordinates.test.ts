import { describe, expect, it } from "vitest";
import {
  destination,
  fromUnitVector,
  geographicDelta,
  toUnitVector,
} from "../SphericalCoordinates.ts";

describe("SphericalCoordinates", () => {
  it("converts geographic positions to unit vectors", () => {
    expect(toUnitVector({ longitude: 0, latitude: 0 }).toPrimitive()).toEqual({
      x: 1,
      y: 0,
      z: 0,
    });
    expect(toUnitVector({ longitude: 0, latitude: 90 }).toPrimitive().z)
      .toBeCloseTo(1);
  });

  it("converts a unit vector back to longitude and latitude", () => {
    const position = fromUnitVector(toUnitVector({ longitude: 35, latitude: -20 }));

    expect(position.longitude).toBeCloseTo(35);
    expect(position.latitude).toBeCloseTo(-20);
  });

  it("returns shortest longitude and direct latitude differences", () => {
    expect(geographicDelta(
      { longitude: -179, latitude: 10 },
      { longitude: 179, latitude: 12 },
    )).toEqual({ longitude: -2, latitude: 2 });
    expect(geographicDelta(
      { longitude: 179, latitude: 12 },
      { longitude: -179, latitude: 10 },
    )).toEqual({ longitude: 2, latitude: -2 });
    expect(geographicDelta(
      { longitude: -180, latitude: 10 },
      { longitude: 180, latitude: 10 },
    )).toEqual({ longitude: 0, latitude: 0 });
  });

  it("calculates a destination along a spherical bearing", () => {
    const position = destination(
      { longitude: 0, latitude: 0 },
      { longitude: 0, latitude: 1 },
      6371000 * Math.PI / 180,
      6371000,
    );

    expect(position.longitude).toBeCloseTo(0);
    expect(position.latitude).toBeCloseTo(1);
  });
});
