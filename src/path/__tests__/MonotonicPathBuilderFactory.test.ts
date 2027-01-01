import { describe, expect, it } from "vitest";
import { AreaFactory } from "../../area/AreaFactory.ts";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { ListFactory } from "../../list/ListFactory.ts";
import { MonotonicPathCursorFactory } from "../../monotonic-path/MonotonicPathCursorFactory.ts";
import { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { MonotonicPathBuilderFactory } from "../MonotonicPathBuilderFactory.ts";

const RADIUS_METERS = 6_371_000;
const TOLERANCE_METERS = 1;
const ANGLE_TOLERANCE_DEGREES = 18;

const coordinateFactory = new CoordinateFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
);
const areaFactory = new AreaFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
  coordinateFactory,
);
const listFactory = new ListFactory<Coordinate>();
const segmentFactory = new SegmentFactory(
  RADIUS_METERS,
  TOLERANCE_METERS,
  ANGLE_TOLERANCE_DEGREES,
);
const cursorFactory = new MonotonicPathCursorFactory(segmentFactory);

describe("MonotonicPathBuilderFactory", () => {
  it("creates a builder that produces a valid monotonic path", () => {
    const factory = new MonotonicPathBuilderFactory(
      listFactory,
      areaFactory,
      segmentFactory,
      cursorFactory,
    );

    const path = factory
      .create(
        coordinateFactory.create(0, 0),
        coordinateFactory.create(1, 0),
      )
      .build();

    expect(path.length).toBe(2);
    expect(path.first().isEqual(coordinateFactory.create(0, 0))).toBe(true);
    expect(path.last().isEqual(coordinateFactory.create(1, 0))).toBe(true);
  });
});
