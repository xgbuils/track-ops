import type { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import {
  OverlappingPathCutsBuilder,
  type OverlappingPathCuts,
} from "./OverlappingPathCutsBuilder.ts";
import { PathCutsIterable } from "./PathCutsIterable.ts";

export type { OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";

export class OverlappedPathFinder {
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(cursorFactory: MonotonicPathCursorFactory) {
    this.#cursorFactory = cursorFactory;
  }

  resolve(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
  ): Array<OverlappingPathCuts> {
    const iterable = new PathCutsIterable(
      pathA,
      pathB,
      this.#cursorFactory,
    );
    const overlappingPathCutsBuilder = new OverlappingPathCutsBuilder();

    for (const [cutsA, cutsB] of iterable) {
      overlappingPathCutsBuilder.add(cutsA, cutsB);
    }

    return overlappingPathCutsBuilder.build();
  }
}
