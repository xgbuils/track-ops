import { BoundaryCut } from "../monotonic-path/BoundaryCut.ts";
import type { MonotonicPath } from "../monotonic-path/MonotonicPath.ts";
import type { OverlappingPathCuts } from "../monotonic-path/OverlappingPathCutsBuilder.ts";
import type { MonotonicPathBuilderFactory } from "./MonotonicPathBuilderFactory.ts";
import { PathCut } from "./PathCut.ts";
import { PathSlicer } from "./PathSlicer.ts";

export type PathSubpathOverlap = {
  subpathIndex: number;
  cuts: OverlappingPathCuts[];
};

export class Path {
  #subpaths: Array<MonotonicPath>;
  #factory: MonotonicPathBuilderFactory;

  constructor(
    subpaths: Array<MonotonicPath>,
    factory: MonotonicPathBuilderFactory,
  ) {
    if (subpaths.length === 0) {
      throw new RangeError("A path must have at least one monotonic subpath.");
    }
    for (let index = 0; index < subpaths.length - 1; index++) {
      const first = subpaths[index];
      const second = subpaths[index + 1];
      const sharesVertex = first.first().isEqual(second.first())
        || first.first().isEqual(second.last())
        || first.last().isEqual(second.first())
        || first.last().isEqual(second.last());
      if (!sharesVertex) {
        throw new RangeError("Path subpaths must share a vertex.");
      }
    }
    this.#subpaths = subpaths;
    this.#factory = factory;
  }

  get(index: number): MonotonicPath {
    return this.#subpaths[index];
  }

  get length(): number {
    return this.#subpaths.length;
  }

  findOverlappingSubpaths(other: MonotonicPath): PathSubpathOverlap[] {
    const overlaps: PathSubpathOverlap[] = [];

    for (let index = 0; index < this.#subpaths.length; index++) {
      const cuts = this.#subpaths[index].findOverlappedPaths(other);
      if (cuts.length > 0) {
        overlaps.push({ subpathIndex: index, cuts });
      }
    }

    return overlaps;
  }

  firstCut(): PathCut {
    return new PathCut(
      0,
      BoundaryCut.atIndex(0, this.#subpaths[0].first()),
    );
  }

  lastCut(): PathCut {
    const lastIndex = this.#subpaths.length - 1;
    const subpath = this.#subpaths[lastIndex];
    return new PathCut(
      lastIndex,
      BoundaryCut.atIndex(subpath.length - 1, subpath.last()),
    );
  }

  cutPosition(cut: PathCut): number {
    const subpath = this.#subpaths[cut.subpathIndex()];
    return subpath.first().distance(cut.coord());
  }

  slice(start: PathCut, end: PathCut): Path {
    const subpaths = new PathSlicer(this.#subpaths, this.#factory)
      .slice(start, end);
    return new Path(subpaths, this.#factory);
  }
}
