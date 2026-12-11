import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { SegmentFactory } from "../SegmentFactory.ts";

describe("SegmentFactory", () => {
  it("creates a segment from its endpoint coordinates", () => {
    const coordinateFactory = new CoordinateFactory(6_371_000, 1, 18);
    const segmentFactory = new SegmentFactory(6_371_000, 1, 18);
    const start = coordinateFactory.create(1, 2);
    const end = coordinateFactory.create(3, 4);

    const segment = segmentFactory.create(start, end);

    expect(segment.toPrimitive()).toEqual([
      { longitude: 1, latitude: 2 },
      { longitude: 3, latitude: 4 },
    ]);
  });

});
