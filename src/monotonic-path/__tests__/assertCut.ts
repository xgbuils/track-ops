import { expect } from "vitest";
import type { Coordinate } from "../../coordinate/Coordinate.ts";
import type { BoundaryCut } from "../MonotonicPath.ts";

function isBoundaryCut(value: Coordinate | BoundaryCut): value is BoundaryCut {
  return "coord" in value;
}

export function assertCut(cut: BoundaryCut) {
  const toHaveEqualCoord = (coordinateOrCut: Coordinate | BoundaryCut): void => {
    const coordinate = isBoundaryCut(coordinateOrCut)
      ? coordinateOrCut.coord
      : coordinateOrCut;
    expect(cut.coord.isEqual(coordinate)).toBe(true);
  };

  return {
    toBeExactlyAtIndex(index: number): void {
      expect(cut.atIndex).toBe(index);
      expect(cut.beforeIndex).toBeUndefined();
      expect(cut.afterIndex).toBeUndefined();
    },

    toBeBetweenIndices(beforeIndex: number, afterIndex: number): void {
      expect(cut.atIndex).toBeUndefined();
      expect(cut.beforeIndex).toBe(beforeIndex);
      expect(cut.afterIndex).toBe(afterIndex);
    },

    toHaveEqualCoord,
  };
}
