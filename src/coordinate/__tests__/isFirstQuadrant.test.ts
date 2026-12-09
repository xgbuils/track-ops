import { describe, expect, it } from "vitest";
import { isFirstQuadrant } from "../isFirstQuadrant.ts";

describe("isFirstQuadrant", () => {
  it("returns true when both values are positive", () => {
    expect(isFirstQuadrant(1, 2)).toBe(true);
  });

  it("returns true when values are zero or non-negative", () => {
    expect(isFirstQuadrant(0, 0)).toBe(true);
    expect(isFirstQuadrant(0, 5)).toBe(true);
    expect(isFirstQuadrant(5, 0)).toBe(true);
  });

  it("returns false when either value is negative", () => {
    expect(isFirstQuadrant(-1, 2)).toBe(false);
    expect(isFirstQuadrant(1, -2)).toBe(false);
    expect(isFirstQuadrant(-1, -2)).toBe(false);
  });
});
