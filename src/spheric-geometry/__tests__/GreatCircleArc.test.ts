import { describe, expect, it } from "vitest";
import { GreatCircleArc } from "../GreatCircleArc.ts";
import { SphericalCoordinates } from "../SphericalCoordinates.ts";

describe("GreatCircleArc", () => {
  it("builds an arc between two geographic positions", () => {
    const arc = GreatCircleArc.fromPositions(
      { longitude: 0, latitude: 0 },
      { longitude: 90, latitude: 0 },
    );
    const [start, end] = arc.endpoints();

    expect(start.angularDistance(end)).toBeCloseTo(Math.PI / 2, 12);
  });

  it("returns the two antipodal intersections of the underlying great circles", () => {
    const equator = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 90 }),
    );

    const intersections = equator.planeIntersections(meridian);

    expect(intersections).toHaveLength(2);
    expect(intersections.map((point) =>
      Math.abs(SphericalCoordinates.fromUnitVector(point).longitude),
    ))
      .toEqual(expect.arrayContaining([0, 180]));
  });

  it("determines whether a point lies on the finite arc", () => {
    const arc = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(arc.contains(SphericalCoordinates.toUnitVector({ longitude: 45, latitude: 0 }))).toBe(true);
    expect(arc.contains(SphericalCoordinates.toUnitVector({ longitude: 100, latitude: 0 }))).toBe(false);
  });

  it("projects a point onto the finite arc", () => {
    const arc = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const point = SphericalCoordinates.toUnitVector({ longitude: 45, latitude: 10 });
    const projection = arc.project(point, 1e-8);

    expect(projection).not.toBeNull();
    expect(SphericalCoordinates.fromUnitVector(projection!)).toEqual({ longitude: 45, latitude: 0 });
  });

  it("returns null when the great-circle projection falls outside the arc", () => {
    const arc = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(arc.project(SphericalCoordinates.toUnitVector({ longitude: 100, latitude: 10 }), 1e-8))
      .toBeNull();
  });

  it("returns the spherical midpoint of its endpoints", () => {
    const arc = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const midpoint = arc.midpoint();

    expect(midpoint).not.toBeNull();
    expect(SphericalCoordinates.fromUnitVector(midpoint!)).toEqual({ longitude: 45, latitude: 0 });
  });

  it("calculates the angle between great-circle planes in radians", () => {
    const equator = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 0 }),
      SphericalCoordinates.toUnitVector({ longitude: 0, latitude: 90 }),
    );

    expect(equator.angleTo(meridian)).toBeCloseTo(Math.PI / 2);
    expect(equator.angleTo(equator)).toBeCloseTo(0);
  });

});
