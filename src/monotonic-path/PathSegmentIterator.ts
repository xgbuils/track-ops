import type { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";

export class PathSegmentIterator
  implements IterableIterator<MonotonicPathCursor>
{
  #cursor: MonotonicPathCursor | null;

  constructor(
    path: MonotonicPath,
    cut: BoundaryCut,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    this.#cursor = cursorFactory.create(path, cut);
  }

  [Symbol.iterator](): IterableIterator<MonotonicPathCursor> {
    return this;
  }

  next(): IteratorResult<MonotonicPathCursor> {
    if (this.#cursor === null) {
      return { done: true, value: undefined };
    }

    const current = this.#cursor;
    this.#cursor = current.advance();
    return { done: false, value: current };
  }
}
