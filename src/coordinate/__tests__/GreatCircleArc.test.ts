import { describe, expect, it } from "vitest";
import { GreatCircleArc } from "../GreatCircleArc.ts";
import { fromUnitVector, toUnitVector } from "../SphericalCoordinates.ts";

describe("GreatCircleArc", () => {
  it("returns the angular length of the arc", () => {
    const arc = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(arc.angularLength()).toBeCloseTo(Math.PI / 2, 12);
  });

  it("returns the two antipodal intersections of the underlying great circles", () => {
    const equator = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 0, latitude: 90 }),
    );

    const intersections = equator.planeIntersections(meridian);

    expect(intersections).toHaveLength(2);
    expect(intersections.map((point) =>
      Math.abs(fromUnitVector(point).longitude),
    ))
      .toEqual(expect.arrayContaining([0, 180]));
  });

  it("determines whether a point lies on the finite arc", () => {
    const arc = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(arc.contains(toUnitVector({ longitude: 45, latitude: 0 }))).toBe(true);
    expect(arc.contains(toUnitVector({ longitude: 100, latitude: 0 }))).toBe(false);
  });

  it("projects a point onto the finite arc", () => {
    const arc = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const point = toUnitVector({ longitude: 45, latitude: 10 });
    const projection = arc.project(point, 1e-8);

    expect(projection).not.toBeNull();
    expect(fromUnitVector(projection!)).toEqual({ longitude: 45, latitude: 0 });
  });

  it("returns null when the great-circle projection falls outside the arc", () => {
    const arc = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );

    expect(arc.project(toUnitVector({ longitude: 100, latitude: 10 }), 1e-8))
      .toBeNull();
  });

  it("returns the spherical midpoint of its endpoints", () => {
    const arc = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const midpoint = arc.midpoint();

    expect(midpoint).not.toBeNull();
    expect(fromUnitVector(midpoint!)).toEqual({ longitude: 45, latitude: 0 });
  });

  it("calculates the angle between great-circle planes in radians", () => {
    const equator = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      toUnitVector({ longitude: 0, latitude: 0 }),
      toUnitVector({ longitude: 0, latitude: 90 }),
    );

    expect(equator.angleTo(meridian)).toBeCloseTo(Math.PI / 2);
    expect(equator.angleTo(equator)).toBeCloseTo(0);
  });

  it("calculates angular travel until two rays reach a given separation", () => {
    const crossing = toUnitVector({ longitude: 0, latitude: 0 });
    const equator = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const meridian = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 0, latitude: 90 }),
    );
    const separation = 0.001;

    const travel = equator.angularTravelUntilSeparation(meridian, separation);

    expect(travel).not.toBeNull();
    const longitude = travel! * 180 / Math.PI;
    const firstPoint = toUnitVector({ longitude, latitude: 0 });
    const secondPoint = toUnitVector({ longitude: 0, latitude: longitude });
    expect(firstPoint.angularDistance(secondPoint)).toBeCloseTo(separation, 12);
  });

  it("returns null when the requested separation cannot be reached", () => {
    const crossing = toUnitVector({ longitude: 0, latitude: 0 });
    const first = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 90, latitude: 0 }),
    );
    const sameRay = new GreatCircleArc(
      crossing,
      toUnitVector({ longitude: 45, latitude: 0 }),
    );

    expect(first.angularTravelUntilSeparation(sameRay, 0.001)).toBeNull();
  });
});
