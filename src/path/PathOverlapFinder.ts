import type { OverlappingPathCuts } from "../monotonic-path/OverlappingPathCutsBuilder.ts";
import type { Path } from "./Path.ts";

export type PathOverlap = {
  subpathA: number;
  subpathB: number;
  cuts: OverlappingPathCuts[];
};

export type PathOverlapResult = {
  overlaps: PathOverlap[];
  nonOverlappingA: number[];
  nonOverlappingB: number[];
};

export class PathOverlapFinder {
  resolve(pathA: Path, pathB: Path): PathOverlapResult {
    const overlaps: PathOverlap[] = [];
    const overlappedA = new Set<number>();
    const overlappedB = new Set<number>();

    for (let subpathB = 0; subpathB < pathB.length; subpathB++) {
      const matches = pathA.findOverlappingSubpaths(pathB.get(subpathB));
      for (const overlap of matches) {
        overlaps.push({
          subpathA: overlap.subpathIndex,
          subpathB,
          cuts: overlap.cuts,
        });
        overlappedA.add(overlap.subpathIndex);
        overlappedB.add(subpathB);
      }
    }

    const nonOverlappingA: number[] = [];
    for (let index = 0; index < pathA.length; index++) {
      if (!overlappedA.has(index)) {
        nonOverlappingA.push(index);
      }
    }

    const nonOverlappingB: number[] = [];
    for (let index = 0; index < pathB.length; index++) {
      if (!overlappedB.has(index)) {
        nonOverlappingB.push(index);
      }
    }

    return {
      overlaps,
      nonOverlappingA,
      nonOverlappingB,
    };
  }
}
