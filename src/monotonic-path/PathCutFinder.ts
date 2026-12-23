import type { Area } from "../area/Area.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { PathSection } from "./PathSection.ts";
import { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import type { PathCrossingSearch } from "./PathCrossingSearch.ts";

export class PathCutFinder {
  #path: MonotonicPath;
  #area: Area;
  #segmentFactory: SegmentFactory;
  #search: PathCrossingSearch;

  constructor(
    path: MonotonicPath,
    area: Area,
    search: PathCrossingSearch,
    segmentFactory: SegmentFactory,
  ) {
    this.#path = path;
    this.#area = area;
    this.#segmentFactory = segmentFactory;
    this.#search = search;
  }

  /**
   * @returns The path boundaries inside the area, or null if they do not intersect.
   *
   * @precondition area fits inside the path's area
   * @precondition area intersects this path
   * @postcondition start and end delimit the path's portion within area
   */
  execute(): PathSection | null {
    const candidate = this.#search.findCutCandidate();
    if (candidate === null) return null;
    if (candidate.kind === "segment") {
      return this.#cutsOnSegment(
        candidate.beforeIndex,
        candidate.afterIndex,
      );
    }
    return this.#cutsFromInsideIndex(candidate.index);
  }

  #cutsOnSegment(
    beforeIndex: number,
    afterIndex: number,
  ): PathSection | null {
    const beforeCoord = this.#path.get(beforeIndex);
    const afterCoord = this.#path.get(afterIndex);
    const clipped = this.#area.clipSegment(beforeCoord, afterCoord);
    if (clipped === null) return null;

    const clippedSegment = this.#segmentFactory.create(
      clipped.start,
      clipped.end,
    );
    const cursor = new MonotonicPathCursor(
      this.#path,
      beforeCoord,
      afterCoord,
      beforeIndex,
      afterIndex,
      this.#segmentFactory,
    );
    return cursor.cutsAtSegment(clippedSegment);
  }

  #cutsFromInsideIndex(insideIndex: number): PathSection {
    const lastIndex = this.#path.length - 1;
    let start: BoundaryCut;
    let end: BoundaryCut;

    if (insideIndex === 0 || this.#area.includes(this.#path.get(0))) {
      start = BoundaryCut.atIndex(0, this.#path.get(0));
    } else {
      const startBoundary = this.#search.findBoundaryIndices(insideIndex, 0);
      const beforeIndex = startBoundary.outsideIndex;
      const afterIndex = startBoundary.insideIndex;
      const cuts = this.#cutsOnSegment(beforeIndex, afterIndex);
      start = cuts?.start()
        ?? BoundaryCut.atIndex(afterIndex, this.#path.get(afterIndex));
    }

    if (insideIndex === lastIndex || this.#area.includes(this.#path.get(lastIndex))) {
      end = BoundaryCut.atIndex(lastIndex, this.#path.get(lastIndex));
    } else {
      const endBoundary = this.#search.findBoundaryIndices(insideIndex, lastIndex);
      const beforeIndex = endBoundary.insideIndex;
      const afterIndex = endBoundary.outsideIndex;
      const cuts = this.#cutsOnSegment(beforeIndex, afterIndex);
      end = cuts?.end()
        ?? BoundaryCut.atIndex(beforeIndex, this.#path.get(beforeIndex));
    }

    return new PathSection(start, end);
  }
}
