import type { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursor } from "./MonotonicPathCursor.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import type { OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";

export class PathCutsIterable implements Iterable<OverlappingPathCuts> {
  #pathA: MonotonicPath;
  #pathB: MonotonicPath;
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    this.#pathA = pathA;
    this.#pathB = pathB;
    this.#cursorFactory = cursorFactory;
  }

  *[Symbol.iterator](): Generator<OverlappingPathCuts, void, unknown> {
    const startCutA = this.#pathA.startCutOverlappingPath(this.#pathB);
    const startCutB = this.#pathB.startCutOverlappingPath(this.#pathA);
    if (startCutA === null || startCutB === null) {
      return;
    }
    let currentA: MonotonicPathCursor | null = this.#cursorFactory.create(
      this.#pathA,
      startCutA,
    );
    let currentB: MonotonicPathCursor | null = this.#cursorFactory.create(
      this.#pathB,
      startCutB,
    );

    while (true) {
      if (currentA === null || currentB === null) {
        return;
      }

      const cursorA: MonotonicPathCursor = currentA;
      const cursorB: MonotonicPathCursor = currentB;
      const intersection = cursorA.toSegment().intersection(cursorB.toSegment());

      const progressOrder = cursorA.compareEndWith(cursorB);
      if (progressOrder <= 0) currentA = cursorA.advance();
      if (progressOrder >= 0) currentB = cursorB.advance();

      if (intersection !== null && !intersection.isDegenerated()) {
        yield [
          cursorA.cutsAtSegment(intersection),
          cursorB.cutsAtSegment(intersection),
        ];
      }
    }
  }
}
