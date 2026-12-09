import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ToleranceAreaFactory } from "../ToleranceAreaFactory.ts";

describe("ToleranceAreaFactory", () => {
  const earthRadiusMeters = 6_371_000;
  const toleranceMeters = 1;
  const coordinateFactory = new CoordinateFactory(
    earthRadiusMeters,
    toleranceMeters,
    18,
  );
  const toleranceAreaFactory = new ToleranceAreaFactory(coordinateFactory);

  it("expands a rectangle by the angular tolerance at its midpoint", () => {
    const start = coordinateFactory.create(0, 0);
    const end = coordinateFactory.create(0.01, 0.01);
    const midpoint = coordinateFactory.create(0.005, 0.005);
    const expectedTolerance = midpoint.angularTolerance();

    const area = toleranceAreaFactory.create(start, end);
    const bounds = area.toPrimitive();

    expect(bounds.west).toBeCloseTo(-expectedTolerance.longitude, 12);
    expect(bounds.east).toBeCloseTo(0.01 + expectedTolerance.longitude, 12);
    expect(bounds.south).toBeCloseTo(-expectedTolerance.latitude, 12);
    expect(bounds.north).toBeCloseTo(0.01 + expectedTolerance.latitude, 12);
    expect(area.includes(start)).toBe(true);
    expect(area.includes(end)).toBe(true);
  });

  it("normalizes reversed corner coordinates before expanding the rectangle", () => {
    const northEast = coordinateFactory.create(2, 42);
    const southWest = coordinateFactory.create(1, 41);
    const midpoint = coordinateFactory.create(1.5, 41.5);
    const expectedTolerance = midpoint.angularTolerance();

    const area = toleranceAreaFactory.create(northEast, southWest);

    expect(area.toPrimitive()).toEqual({
      north: 42 + expectedTolerance.latitude,
      south: 41 - expectedTolerance.latitude,
      east: 2 + expectedTolerance.longitude,
      west: 1 - expectedTolerance.longitude,
    });
  });

  it("expands longitude farther at high latitudes", () => {
    const coordinate = coordinateFactory.create(0, 80);
    const area = toleranceAreaFactory.create(coordinate, coordinate);
    const longitudeMargin = coordinate.angularTolerance().longitude;
    const latitudeMargin = coordinate.angularTolerance().latitude;

    expect(area.toPrimitive().east).toBeCloseTo(longitudeMargin, 12);
    expect(area.toPrimitive().north).toBeCloseTo(80 + latitudeMargin, 12);
  });
});
