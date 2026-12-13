import type { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";

export class MonotonicPathCursorFactory {
  #segmentFactory: SegmentFactory;

  constructor(segmentFactory: SegmentFactory) {
    this.#segmentFactory = segmentFactory;
  }

  create(path: MonotonicPath, cut: BoundaryCut): MonotonicPathCursor {
    const location = cut.location();
    if (location.kind === "segment") {
      return new MonotonicPathCursor(
        path,
        cut.coord(),
        path.get(location.afterIndex),
        location.beforeIndex,
        location.afterIndex,
        this.#segmentFactory,
      );
    }

    const index = location.index;
    if (index === path.length - 1) {
      return new MonotonicPathCursor(
        path,
        path.get(index - 1),
        path.get(index),
        index - 1,
        index,
        this.#segmentFactory,
      );
    }

    return new MonotonicPathCursor(
      path,
      path.get(index),
      path.get(index + 1),
      index,
      index + 1,
      this.#segmentFactory,
    );
  }
}
