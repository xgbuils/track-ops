import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { List } from "../list/List.ts";
import { ReversedList } from "../list/ReversedList.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { MonotonicPathOverlapFinder } from "./MonotonicPathOverlapFinder.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import type { OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";

export { BoundaryCut } from "./BoundaryCut.ts";

export class MonotonicPath {
  #coords: List<Coordinate>;
  #overlapFinder: MonotonicPathOverlapFinder;

  constructor(
    coords: List<Coordinate>,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    if (coords.length < 2) {
      throw new RangeError("A monotonic path must have at least two coordinates.");
    }
    this.#coords = coords.first().diff(coords.last()).toStep().isNegative()
      ? new ReversedList(coords)
      : coords;
    this.#overlapFinder = new MonotonicPathOverlapFinder(
      areaFactory,
      segmentFactory,
      cursorFactory,
    );
  }

  first(): Coordinate {
    return this.#coords.first();
  }

  last(): Coordinate {
    return this.#coords.last();
  }

  get(index: number): Coordinate {
    return this.#coords.get(index);
  }

  get length(): number {
    return this.#coords.length;
  }

  toPrimitive() {
    const result = [];

    for (let index = 0; index < this.#coords.length; index++) {
      result.push(this.#coords.get(index).toPrimitive());
    }

    return result;
  }

  findOverlappedPaths(other: MonotonicPath): OverlappingPathCuts[] {
    return this.#overlapFinder.resolve(this, other);
  }
}
