import type { Area } from "../area/Area.ts";
import { SegmentClipper } from "../area/SegmentClipper.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { PathCrossingSearch } from "./PathCrossingSearch.ts";

export class PathStartCutFinder {
  #path: MonotonicPath;
  #area: Area;
  #segmentFactory: SegmentFactory;
  #search: PathCrossingSearch;
  #clipper: SegmentClipper;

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
    this.#clipper = new SegmentClipper(area.toPrimitive());
  }

  /**
   * @returns The cut where the path enters the area, or null if the path
   * does not cross the area.
   *
   * @precondition area fits inside the path's area
   */
  resolve(): BoundaryCut | null {
    const candidate = this.#search.findCutCandidate();
    if (candidate === null) return null;
    if (candidate.kind === "segment") {
      return this.#cutOnSegment(candidate.beforeIndex, candidate.afterIndex);
    }
    return this.#cutFromInsideIndex(candidate.index);
  }

  #cutOnSegment(beforeIndex: number, afterIndex: number): BoundaryCut | null {
    const beforeCoord = this.#path.get(beforeIndex);
    const afterCoord = this.#path.get(afterIndex);
    const clipped = this.#clipper.resolve(beforeCoord, afterCoord);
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
    return cursor.cutsAtSegment(clippedSegment).start();
  }

  #cutFromInsideIndex(insideIndex: number): BoundaryCut {
    if (insideIndex === 0 || this.#area.includes(this.#path.get(0))) {
      return BoundaryCut.atIndex(0, this.#path.get(0));
    }

    const startBoundary = this.#search.findBoundaryIndices(insideIndex, 0);
    const beforeIndex = startBoundary.outsideIndex;
    const afterIndex = startBoundary.insideIndex;
    return this.#cutOnSegment(beforeIndex, afterIndex)
      ?? BoundaryCut.atIndex(afterIndex, this.#path.get(afterIndex));
  }
}
