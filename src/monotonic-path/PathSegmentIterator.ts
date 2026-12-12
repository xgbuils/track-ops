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
    const location = cut.location();
    if (location.kind === "segment") {
      return new SegmentCursor(
        cut.coord(),
        this.#path.get(location.afterIndex),
        location.beforeIndex,
        location.afterIndex,
        this.#segmentFactory,
      );
    }

    const index = location.index;
    if (index === this.#path.length - 1) {
      return new SegmentCursor(
        this.#path.get(index - 1),
        this.#path.get(index),
        index - 1,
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
