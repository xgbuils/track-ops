import { expect } from "vitest";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import type { SegmentFactory } from "../../segment/SegmentFactory.ts";
import { BoundaryCut } from "../BoundaryCut.ts";
import type { MonotonicPath } from "../MonotonicPath.ts";
import { SegmentCursor } from "../SegmentCursor.ts";

function isBoundaryCut(value: Coordinate | BoundaryCut): value is BoundaryCut {
  return value instanceof BoundaryCut;
}

export function assertCut(
  cut: BoundaryCut,
  path: MonotonicPath,
  segmentFactory: SegmentFactory,
) {
  const cursor = toSegmentCursor(cut, path, segmentFactory);

  const toHaveEqualCoord = (coordinateOrCut: Coordinate | BoundaryCut): void => {
    const coordinate = isBoundaryCut(coordinateOrCut)
      ? coordinateOrCut.coord()
      : coordinateOrCut;
    expect(cut.coord().isEqual(coordinate)).toBe(true);
  };

  const expectSegment = (actual: ReturnType<SegmentFactory["create"]>, expected: ReturnType<SegmentFactory["create"]>) => {
    const [actualStart, actualEnd] = actual.toPrimitive();
    const [expectedStart, expectedEnd] = expected.toPrimitive();
    expect(actualStart.longitude).toBeCloseTo(expectedStart.longitude, 12);
    expect(actualStart.latitude).toBeCloseTo(expectedStart.latitude, 12);
    expect(actualEnd.longitude).toBeCloseTo(expectedEnd.longitude, 12);
    expect(actualEnd.latitude).toBeCloseTo(expectedEnd.latitude, 12);
  };

  return {
    toBeExactlyAtIndex(index: number): void {
      const beforeIndex = index === 0
        ? 0
        : index === path.length - 1
          ? index - 1
          : index;
      const afterIndex = index === path.length - 1 ? index : index + 1;
      const expected = segmentFactory.create(
        path.get(beforeIndex),
        path.get(afterIndex),
      );
      expectSegment(cursor.toSegment(), expected);
      expect(cut.coord().isEqual(path.get(index))).toBe(true);
    },

    toBeBetweenIndices(beforeIndex: number, afterIndex: number): void {
      const expected = segmentFactory.create(
        cut.coord(),
        path.get(afterIndex),
      );
      expectSegment(cursor.toSegment(), expected);
    },

    toHaveEqualCoord,
  };
}

function toSegmentCursor(
  cut: BoundaryCut,
  path: MonotonicPath,
  segmentFactory: SegmentFactory,
): SegmentCursor {
  const beforeIndex = cut.beforeIndex();
  const afterIndex = cut.afterIndex();
  if (beforeIndex !== null && afterIndex !== null) {
    return new SegmentCursor(
      cut.coord(),
      path.get(afterIndex),
      beforeIndex,
      afterIndex,
      segmentFactory,
    );
  }

  const index = cut.atIndex();
  if (index === null) {
    throw new RangeError("A path cut must identify a path index or segment.");
  }
  if (index === path.length - 1) {
    return new SegmentCursor(
      path.get(index - 1),
      path.get(index),
      index - 1,
      index,
      segmentFactory,
    );
  }

  return new SegmentCursor(
    path.get(index),
    path.get(index + 1),
    index,
    index + 1,
    segmentFactory,
  );
}
