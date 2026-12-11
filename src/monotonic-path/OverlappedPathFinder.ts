import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import type { ToleranceAreaFactory } from "../area/ToleranceAreaFactory.ts";
import type { Area } from "../area/Area.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { InnerPathCuts } from "./InnerPathCuts.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";
import { PathSegmentIterator } from "./PathSegmentIterator.ts";

export type OverlappingPathCuts = [InnerPathCuts, InnerPathCuts];

export class OverlappedPathFinder {
  #segmentFactory: SegmentFactory;
  #coordinateFactory: CoordinateFactory;
  #toleranceAreaFactory: ToleranceAreaFactory;

  constructor(
    segmentFactory: SegmentFactory,
    coordinateFactory: CoordinateFactory,
    toleranceAreaFactory: ToleranceAreaFactory,
  ) {
    this.#segmentFactory = segmentFactory;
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

  #appendOverlap(
    overlaps: Array<OverlappingPathCuts>,
    cutsA: InnerPathCuts,
    cutsB: InnerPathCuts,
  ): void {
    const lastIndex = overlaps.length - 1;
    const previous = overlaps[lastIndex];
    if (previous !== undefined) {
      const [previousA, previousB] = previous;
      if (previousA.continuesWith(cutsA) && previousB.continuesWith(cutsB)) {
        overlaps[lastIndex] = [
          previousA.mergedWith(cutsA),
          previousB.mergedWith(cutsB),
        ];
        return;
      }
    }

    overlaps.push([cutsA, cutsB]);
  }

  findOverlappingPathCuts(
    pathA: MonotonicPath,
    pathB: MonotonicPath,
  ): Array<OverlappingPathCuts> {
    const pathAreaA = pathA.getArea();
    const pathAreaB = pathB.getArea();
    const candidateAreaA = pathAreaA.getOverlap(this.#expandArea(pathAreaB));
    const candidateAreaB = pathAreaB.getOverlap(this.#expandArea(pathAreaA));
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
      this.#segmentFactory,
    );
    const iteratorB = new PathSegmentIterator(
      pathB,
      startCutB,
      this.#segmentFactory,
    );
    let currentA = iteratorA.next();
    let currentB = iteratorB.next();
    const overlappingPathCuts: Array<OverlappingPathCuts> = [];

    while (!currentA.done && !currentB.done) {
      const cursorA = currentA.value;
      const cursorB = currentB.value;
      const segmentA = cursorA.toSegment();
      const segmentB = cursorB.toSegment();
      const intersection = segmentA.intersection(segmentB);

      if (intersection !== null && !intersection.isDegenerated()) {
        const [start, end] = intersection.toPrimitive();
        const startA = this.#coordinateFactory.create(
          start.longitude,
          start.latitude,
        );
        const endA = this.#coordinateFactory.create(
          end.longitude,
          end.latitude,
        );
        const startB = this.#coordinateFactory.create(
          start.longitude,
          start.latitude,
        );
        const endB = this.#coordinateFactory.create(
          end.longitude,
          end.latitude,
        );
        const cutsA = new InnerPathCuts(
          cursorA.cutAtCoordinate(pathA, startA),
          cursorA.cutAtCoordinate(pathA, endA),
        );
        const cutsB = new InnerPathCuts(
          cursorB.cutAtCoordinate(pathB, startB),
          cursorB.cutAtCoordinate(pathB, endB),
        );
        this.#appendOverlap(overlappingPathCuts, cutsA, cutsB);
      }

      const progressOrder = cursorA.compareEndWith(cursorB);
      if (progressOrder <= 0) currentA = iteratorA.next();
      if (progressOrder >= 0) currentB = iteratorB.next();
    }

    return overlappingPathCuts;
  }
}
