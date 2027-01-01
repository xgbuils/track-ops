import { AreaBuilder } from "../area/AreaBuilder.ts";
import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import { OverlappingPathCutsBuilder, type OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";
import { PathCrossingSearch } from "./PathCrossingSearch.ts";
import { PathCutsIterable } from "./PathCutsIterable.ts";
import { PathStartCutFinder } from "./PathStartCutFinder.ts";

export class MonotonicPathOverlapFinder {
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    this.#areaFactory = areaFactory;
    this.#segmentFactory = segmentFactory;
    this.#cursorFactory = cursorFactory;
  }

  resolve(pathA: MonotonicPath, pathB: MonotonicPath): OverlappingPathCuts[] {
    const areaA = this.#areaOf(pathA);
    const areaB = this.#areaOf(pathB);
    const startCutA = this.#startCutOverlappingPath(pathA, areaA, areaB);
    const startCutB = this.#startCutOverlappingPath(pathB, areaB, areaA);
    const iterable = new PathCutsIterable(
      pathA,
      startCutA,
      pathB,
      startCutB,
      this.#cursorFactory,
    );
    const builder = new OverlappingPathCutsBuilder();

    for (const [cutsA, cutsB] of iterable) {
      builder.add(cutsA, cutsB);
    }

    return builder.build();
  }

  #startCutOverlappingPath(
    path: MonotonicPath,
    pathArea: Area,
    otherArea: Area,
  ): BoundaryCut | null {
    const candidateArea = pathArea.computeOverlap(otherArea.expandTolerance());
    if (candidateArea === null) {
      return null;
    }
    return new PathStartCutFinder(
      path,
      candidateArea,
      new PathCrossingSearch(path, candidateArea, this.#areaFactory),
      this.#segmentFactory,
    ).resolve()
      ?? BoundaryCut.atIndex(0, path.first());
  }

  #areaOf(path: MonotonicPath): Area {
    const builder = new AreaBuilder(path.first(), this.#areaFactory);
    for (let index = 1; index < path.length; index++) {
      builder.add(path.get(index));
    }
    return builder.build();
  }
}
