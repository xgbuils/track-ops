import { describe, expect, it } from "vitest";
import { Coordinate } from "../Coordinate.ts";

describe("Coordinate", () => {
  const EARTH_RADIUS = 6371000; // meters

  it("returns zero distance for identical coordinates", () => {
    const a = new Coordinate(2.1734, 41.3851, EARTH_RADIUS, 10);
    const b = new Coordinate(2.1734, 41.3851, EARTH_RADIUS, 10);

    expect(a.distance(b)).toBeCloseTo(0, 6);
  });

  it("calculates haversine distance between two coordinates", () => {
    // ~111.19 km per degree of latitude near the equator
    const a = new Coordinate(0, 0, EARTH_RADIUS, 10);
    const b = new Coordinate(0, 1, EARTH_RADIUS, 10);

    expect(a.distance(b)).toBeCloseTo(111194.9, 0);
  });

  it("calculates the spherical midpoint", () => {
    const first = new Coordinate(0, 0, EARTH_RADIUS, 10);
    const second = new Coordinate(90, 0, EARTH_RADIUS, 10);

    const midpoint = first.midpointWith(second);

    expect(midpoint.toPrimitive().longitude).toBeCloseTo(45, 12);
    expect(midpoint.toPrimitive().latitude).toBeCloseTo(0, 12);
    expect(midpoint.distance(first)).toBeCloseTo(
      midpoint.distance(second),
      6,
    );
  });

  it("returns latitude and longitude tolerances in degrees", () => {
    const tolerance = 100;
    const equator = new Coordinate(0, 0, EARTH_RADIUS, tolerance);
    const highLatitude = new Coordinate(0, 60, EARTH_RADIUS, tolerance);
    const expectedLatitudeTolerance = tolerance / EARTH_RADIUS * 180 / Math.PI;

    expect(equator.angularTolerance().latitude).toBeCloseTo(
      expectedLatitudeTolerance,
      12,
    );
    expect(equator.angularTolerance().longitude).toBeCloseTo(
      expectedLatitudeTolerance,
      12,
    );
    expect(highLatitude.angularTolerance().latitude).toBeCloseTo(
      expectedLatitudeTolerance,
      12,
    );
    expect(highLatitude.angularTolerance().longitude).toBeGreaterThan(
      equator.angularTolerance().longitude,
    );
  });

  it("returns a full longitude margin at the pole", () => {
    const coordinate = new Coordinate(0, 90, EARTH_RADIUS, 100);

    expect(coordinate.angularTolerance().longitude).toBe(180);
  });

  it("checks equality against tolerance", () => {
    const base = new Coordinate(0, 0, EARTH_RADIUS, 200_000);
    const near = new Coordinate(0, 1, EARTH_RADIUS, 200_000); // ~111.2 km < 200 km
    const far = new Coordinate(0, 5, EARTH_RADIUS, 200_000); // ~556 km >= 200 km

    expect(base.isEqual(near)).toBe(true);
    expect(base.isEqual(far)).toBe(false);
  });

  it("computes coordinate difference via diff", () => {
    const a = new Coordinate(10, 20, EARTH_RADIUS, 1);
    const b = new Coordinate(4, 25, EARTH_RADIUS, 1);
    const diff = a.diff(b);

    expect(diff.isFirstQuadrant()).toBe(false); // lon diff is +6, lat diff is -5
  });

  it("moves toward a target coordinate by a parameter", () => {
    const start = new Coordinate(0, 0, EARTH_RADIUS, 10);
    const end = new Coordinate(10, 20, EARTH_RADIUS, 10);

    expect(start.toward(end, 0)).toBe(start);
    expect(start.toward(end, 1)).toBe(end);
    expect(start.toward(end, 0.5).toPrimitive()).toEqual({
      longitude: 5,
      latitude: 10,
    });
    expect(start.toward(end, -1).toPrimitive()).toEqual({
      longitude: -10,
      latitude: -20,
    });
  });

  it("computes component-wise min and max preserving radius and tolerance", () => {
    const a = new Coordinate(10, 5, EARTH_RADIUS, 15);
    const b = new Coordinate(3, 12, EARTH_RADIUS, 15);

    const min = a.min(b);
    const max = a.max(b);

    expect(min.toPrimitive()).toEqual({ longitude: 3, latitude: 5 });
    expect(max.toPrimitive()).toEqual({ longitude: 10, latitude: 12 });
    expect(min.distance(new Coordinate(3, 5, EARTH_RADIUS, 15))).toBe(0);
    expect(max.isEqual(new Coordinate(10, 12, EARTH_RADIUS, 15))).toBe(true);
  });

  it("formats string and primitive representations", () => {
    const coord = new Coordinate(-3.7038, 40.4168, EARTH_RADIUS, 5);

    expect(coord.toString()).toBe("(-3.7038, 40.4168)");
    expect(coord.toPrimitive()).toEqual({
      longitude: -3.7038,
      latitude: 40.4168,
    });
  });
});
