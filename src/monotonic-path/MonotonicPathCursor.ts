import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import type { Segment } from "../segment/Segment.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { PathSection } from "./PathSection.ts";
import type { MonotonicPath } from "./MonotonicPath.ts";

export class MonotonicPathCursor {
  #path: MonotonicPath;
  #start: Coordinate;
  #end: Coordinate;
  #beforeIndex: number;
  #afterIndex: number;
  #segmentFactory: SegmentFactory;

  constructor(
    path: MonotonicPath,
    start: Coordinate,
    end: Coordinate,
    beforeIndex: number,
    afterIndex: number,
    segmentFactory: SegmentFactory,
  ) {
    this.#path = path;
    this.#start = start;
    this.#end = end;
    this.#beforeIndex = beforeIndex;
    this.#afterIndex = afterIndex;
    this.#segmentFactory = segmentFactory;
  }

  advance(): MonotonicPathCursor | null {
    if (this.#afterIndex === this.#path.length - 1) {
      return null;
    }

    const beforeIndex = this.#afterIndex;
    const afterIndex = beforeIndex + 1;
    return new MonotonicPathCursor(
      this.#path,
      this.#path.get(beforeIndex),
      this.#path.get(afterIndex),
      beforeIndex,
      afterIndex,
      this.#segmentFactory,
    );
  }

  cutsAtSegment(segment: Segment): PathSection {
    const [first, last] = segment.toPair();
    return new PathSection(
      this.#cutAtCoordinate(first),
      this.#cutAtCoordinate(last),
    );
  }

  #cutAtCoordinate(coord: Coordinate): BoundaryCut {
    const before = this.#path.get(this.#beforeIndex);
    const after = this.#path.get(this.#afterIndex);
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

    const t = beforeDistance / (beforeDistance + afterDistance);
    return BoundaryCut.between(this.#beforeIndex, this.#afterIndex, coord, t);
  }

  toSegment(): Segment {
    return this.#segmentFactory.create(this.#start, this.#end);
  }

  compareEndWith(other: MonotonicPathCursor): number {
    return other.#end.diff(this.#end).toSign();
  }
}
