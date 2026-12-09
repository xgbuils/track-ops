import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../CoordinateFactory.ts";

describe("CoordinateFactory", () => {
  it("creates coordinates configured with the factory radius and tolerance", () => {
    const factory = new CoordinateFactory(6371000, 50, 18);
    const coord = factory.create(2.1734, 41.3851);

    expect(coord.toPrimitive()).toEqual({
      longitude: 2.1734,
      latitude: 41.3851,
    });
    expect(coord.getAngleTolerance()).toBe(18);
    expect(coord.toString()).toBe("(2.1734, 41.3851)");
    expect(coord.isEqual(factory.create(2.1734, 41.3851))).toBe(true);
  });
});
