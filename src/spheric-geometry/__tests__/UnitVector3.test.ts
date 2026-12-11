import { describe, expect, it } from "vitest";
import { UnitVector3 } from "../UnitVector3.ts";
import { Vector3 } from "../Vector3.ts";

describe("UnitVector3", () => {
  it("rejects vectors that do not have unit magnitude", () => {
    expect(() => new UnitVector3(2, 0, 0)).toThrow(RangeError);
    expect(() => new UnitVector3(1 + Number.EPSILON * 8, 0, 0))
      .toThrow(RangeError);
    expect(() => new UnitVector3(Number.NaN, 0, 0)).toThrow(RangeError);
  });

  it("accepts unit vectors with rounding error within four machine epsilons", () => {
    expect(() => new UnitVector3(1 + Number.EPSILON * 2, 0, 0)).not.toThrow();
  });

  it("creates a unit vector by normalizing another vector", () => {
    const vector = UnitVector3.normalized(new Vector3(0, 3, 4));
    const position = vector.toPrimitive();

    expect(vector).toBeInstanceOf(UnitVector3);
    expect(position.x).toBe(0);
    expect(position.y).toBeCloseTo(0.6);
    expect(position.z).toBeCloseTo(0.8);
    expect(vector.magnitude()).toBeCloseTo(1);
  });

  it("rejects normalizing a zero vector", () => {
    expect(() => UnitVector3.normalized(new Vector3(0, 0, 0))).toThrow(RangeError);
  });

  it("normalizes vectors with very large components", () => {
    const vector = UnitVector3.normalized(new Vector3(1e300, 1e300, 0));

    expect(vector.magnitude()).toBeCloseTo(1);
    expect(vector.toPrimitive().x).toBeCloseTo(Math.SQRT1_2);
    expect(vector.toPrimitive().y).toBeCloseTo(Math.SQRT1_2);
  });

  it("calculates angular distance in radians", () => {
    const xAxis = new UnitVector3(1, 0, 0);
    const yAxis = new UnitVector3(0, 1, 0);

    expect(xAxis.angularDistance(xAxis)).toBe(0);
    expect(xAxis.angularDistance(yAxis)).toBeCloseTo(Math.PI / 2);
  });

  it("returns the opposite unit vector", () => {
    const vector = new UnitVector3(1, 0, 0);

    const opposite = vector.opposite();

    expect(opposite).toBeInstanceOf(UnitVector3);
    expect(opposite.toPrimitive().x).toBeCloseTo(-1, 12);
    expect(opposite.toPrimitive().y).toBeCloseTo(0, 12);
    expect(opposite.toPrimitive().z).toBeCloseTo(0, 12);
  });
});
