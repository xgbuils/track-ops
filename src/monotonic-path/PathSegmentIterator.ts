import type { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import { SegmentCursor } from "./SegmentCursor.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";

export class PathSegmentIterator
  implements IterableIterator<SegmentCursor>
{
  #path: MonotonicPath;
  #cursor: SegmentCursor | null;
  #segmentFactory: SegmentFactory;

  constructor(
    path: MonotonicPath,
    cut: BoundaryCut,
    segmentFactory: SegmentFactory,
  ) {
    this.#path = path;
    this.#segmentFactory = segmentFactory;
    this.#cursor = this.#cursorAtCut(cut);
  }

  [Symbol.iterator](): IterableIterator<SegmentCursor> {
    return this;
  }

  next(): IteratorResult<SegmentCursor> {
    if (this.#cursor === null) {
      return { done: true, value: undefined };
    }

    const current = this.#cursor;
    this.#cursor = current.advance(this.#path);
    return { done: false, value: current };
  }

  #cursorAtCut(cut: BoundaryCut): SegmentCursor {
    const beforeIndex = cut.beforeIndex();
    const afterIndex = cut.afterIndex();
    if (beforeIndex !== null && afterIndex !== null) {
      return new SegmentCursor(
        cut.coord(),
        this.#path.get(afterIndex),
        beforeIndex,
        afterIndex,
        this.#segmentFactory,
      );
    }

    const index = cut.atIndex();
    if (index === null) {
      throw new RangeError("A path cut must identify a path index or segment.");
    }
    if (index === this.#path.length - 1) {
      const beforeIndex = index - 1;
      return new SegmentCursor(
        this.#path.get(beforeIndex),
        this.#path.get(index),
        beforeIndex,
        index,
        this.#segmentFactory,
      );
    }

    return new SegmentCursor(
      this.#path.get(index),
      this.#path.get(index + 1),
      index,
      index + 1,
      this.#segmentFactory,
    );
  }
}
