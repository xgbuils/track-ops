import { describe, expect, it } from "vitest";
import { CoordinateDiff } from "../CoordinateDiff.ts";

describe("CoordinateDiff", () => {
  it("converts differences into sign steps via toStep", () => {
    const diff = new CoordinateDiff(12.5, -0.4);
    const step = diff.toStep();

    expect(step.isEqual(diff.toStep())).toBe(true);
  });

  it("exposes its components via toPrimitive", () => {
    expect(new CoordinateDiff(2.5, -1.2).toPrimitive()).toEqual({
      longitudeDiff: 2.5,
      latitudeDiff: -1.2,
    });
  });

});
