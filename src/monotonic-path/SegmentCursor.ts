import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import type { Segment } from "../segment/Segment.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { InnerPathCuts } from "./InnerPathCuts.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";

export class SegmentCursor {
  #start: Coordinate;
  #end: Coordinate;
  #beforeIndex: number;
  #afterIndex: number;
  #segmentFactory: SegmentFactory;

  constructor(
    start: Coordinate,
    end: Coordinate,
    beforeIndex: number,
    afterIndex: number,
    segmentFactory: SegmentFactory,
  ) {
    this.#start = start;
    this.#end = end;
    this.#beforeIndex = beforeIndex;
    this.#afterIndex = afterIndex;
    this.#segmentFactory = segmentFactory;
  }

  advance(path: MonotonicPath): SegmentCursor | null {
    if (this.#afterIndex === path.length - 1) {
      return null;
    }

    const beforeIndex = this.#afterIndex;
    const afterIndex = beforeIndex + 1;
    return new SegmentCursor(
      path.get(beforeIndex),
      path.get(afterIndex),
      beforeIndex,
      afterIndex,
      this.#segmentFactory,
    );
  }

  #cutAtCoordinate(
    path: MonotonicPath,
    coord: Coordinate,
  ): BoundaryCut {
    const before = path.get(this.#beforeIndex);
    const after = path.get(this.#afterIndex);
    const beforeDistance = before.distance(coord);
    const afterDistance = after.distance(coord);
    let extremeCoord = after;
    let extremeIndex = this.#afterIndex;
    if (beforeDistance < afterDistance) {
      extremeCoord = before;
      extremeIndex = this.#beforeIndex;
    }

    if (extremeCoord.isEqual(coord)) {
      return BoundaryCut.atIndex(extremeIndex, extremeCoord);
    }

    return BoundaryCut.between(this.#beforeIndex, this.#afterIndex, coord);
  }

  cutsAtSegment(path: MonotonicPath, segment: Segment): InnerPathCuts {
    return new InnerPathCuts(
      this.#cutAtCoordinate(path, segment.first()),
      this.#cutAtCoordinate(path, segment.last()),
    );
  }

  toSegment(): Segment {
    return this.#segmentFactory.create(this.#start, this.#end);
  }

  compareEndWith(other: SegmentCursor): number {
    return other.#end.diff(this.#end).toSign();
  }
}
