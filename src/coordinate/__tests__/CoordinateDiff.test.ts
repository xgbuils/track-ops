import { describe, expect, it } from "vitest";
import { CoordinateDiff } from "../CoordinateDiff.ts";

describe("CoordinateDiff", () => {
  it("detects when both differences are in the first quadrant", () => {
    const diff = new CoordinateDiff(2.5, 1.2);

    expect(diff.isFirstQuadrant()).toBe(true);
  });

  it("returns false when either difference is negative", () => {
    expect(new CoordinateDiff(-1, 2).isFirstQuadrant()).toBe(false);
    expect(new CoordinateDiff(1, -2).isFirstQuadrant()).toBe(false);
  });

  it("converts differences into sign steps via toStep", () => {
    const diff = new CoordinateDiff(12.5, -0.4);
    const step = diff.toStep();

    expect(step.isEqual(diff.toStep())).toBe(true);
    expect(step.isFirstQuadrantStep()).toBe(false);
    expect(step.isMotionless()).toBe(false);
  });

  it("converts zero differences into a motionless step", () => {
    const step = new CoordinateDiff(0, 0).toStep();

    expect(step.isMotionless()).toBe(true);
  });

});
