import type { Area } from "../area/Area.ts";
import type { ToleranceAreaFactory } from "../area/ToleranceAreaFactory.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import {
  OverlappingPathCutsBuilder,
  type OverlappingPathCuts,
} from "./OverlappingPathCutsBuilder.ts";
import { PathSegmentIterator } from "./PathSegmentIterator.ts";

export type { OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";

export class OverlappedPathFinder {
  #cursorFactory: MonotonicPathCursorFactory;
  #coordinateFactory: CoordinateFactory;
  #toleranceAreaFactory: ToleranceAreaFactory;

  constructor(
    cursorFactory: MonotonicPathCursorFactory,
    coordinateFactory: CoordinateFactory,
    toleranceAreaFactory: ToleranceAreaFactory,
  ) {
    this.#cursorFactory = cursorFactory;
    this.#coordinateFactory = coordinateFactory;
    this.#toleranceAreaFactory = toleranceAreaFactory;
  }

  #expandArea(area: Area): Area {
    const { north, south, east, west } = area.toPrimitive();
    return this.#toleranceAreaFactory.create(
      this.#coordinateFactory.create(west, south),
      this.#coordinateFactory.create(east, north),
    );
  }

  findOverlappingPathCuts(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
  ): Array<OverlappingPathCuts> {
    const pathAreaA = pathA.getArea();
    const pathAreaB = pathB.getArea();
    const candidateAreaA = pathAreaA.computeOverlap(this.#expandArea(pathAreaB));
    const candidateAreaB = pathAreaB.computeOverlap(this.#expandArea(pathAreaA));
    if (candidateAreaA === null || candidateAreaB === null) return [];

    const pathCutsA = pathA.findPathCuts(candidateAreaA);
    const pathCutsB = pathB.findPathCuts(candidateAreaB);
    const startCutA = pathCutsA?.start()
      ?? BoundaryCut.atIndex(0, pathA.first());
    const startCutB = pathCutsB?.start()
      ?? BoundaryCut.atIndex(0, pathB.first());

    const iteratorA = new PathSegmentIterator(
      pathA,
      startCutA,
      this.#cursorFactory,
    );
    const iteratorB = new PathSegmentIterator(
      pathB,
      startCutB,
      this.#cursorFactory,
    );
    let currentA = iteratorA.next();
    let currentB = iteratorB.next();
    const overlappingPathCutsBuilder = new OverlappingPathCutsBuilder();

    while (!currentA.done && !currentB.done) {
      const cursorA = currentA.value;
      const cursorB = currentB.value;
      const segmentA = cursorA.toSegment();
      const segmentB = cursorB.toSegment();
      const intersection = segmentA.intersection(segmentB);

      if (intersection !== null && !intersection.isDegenerated()) {
        const cutsA = cursorA.cutsAtSegment(intersection);
        const cutsB = cursorB.cutsAtSegment(intersection);
        overlappingPathCutsBuilder.add(cutsA, cutsB);
      }

      const progressOrder = cursorA.compareEndWith(cursorB);
      if (progressOrder <= 0) currentA = iteratorA.next();
      if (progressOrder >= 0) currentB = iteratorB.next();
    }

    return overlappingPathCutsBuilder.build();
  }
}
