import { describe, expect, it } from "vitest";
import { CoordinateStep } from "../CoordinateStep.ts";

describe("CoordinateStep", () => {
  it("compares steps with isEqual", () => {
    const a = new CoordinateStep(1, -1);
    const same = new CoordinateStep(1, -1);
    const different = new CoordinateStep(1, 0);

    expect(a.isEqual(same)).toBe(true);
    expect(a.isEqual(different)).toBe(false);
  });

  it("checks collinearity with isParallel and rejects motionless steps", () => {
    const diagonal = new CoordinateStep(1, 1);
    const oppositeDiagonal = new CoordinateStep(-1, -1);
    const perpendicular = new CoordinateStep(1, -1);
    const horizontal = new CoordinateStep(1, 0);
    const motionless = new CoordinateStep(0, 0);

    expect(diagonal.isParallel(oppositeDiagonal)).toBe(true);
    expect(horizontal.isParallel(new CoordinateStep(-1, 0))).toBe(true);
    expect(diagonal.isParallel(perpendicular)).toBe(false);
    expect(horizontal.isParallel(motionless)).toBe(false);
    expect(motionless.isParallel(motionless)).toBe(false);
  });

  it("checks whether the step is in the first quadrant", () => {
    expect(new CoordinateStep(1, 1).isFirstQuadrantStep()).toBe(true);
    expect(new CoordinateStep(0, 1).isFirstQuadrantStep()).toBe(true);
    expect(new CoordinateStep(-1, 1).isFirstQuadrantStep()).toBe(false);
  });

  it("reverses step direction via toReversed", () => {
    const step = new CoordinateStep(1, -1);
    const reversed = step.toReversed();

    expect(reversed.isEqual(new CoordinateStep(-1, 1))).toBe(true);
  });
});
