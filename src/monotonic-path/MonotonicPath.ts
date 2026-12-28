import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { List } from "../list/List.ts";
import { ReversedList } from "../list/ReversedList.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";
import { OverlappingPathCutsBuilder, type OverlappingPathCuts } from "./OverlappingPathCutsBuilder.ts";
import { PathCrossingSearch } from "./PathCrossingSearch.ts";
import { PathCutsIterable } from "./PathCutsIterable.ts";
import { PathStartCutFinder } from "./PathStartCutFinder.ts";

export { BoundaryCut } from "./BoundaryCut.ts";

export class MonotonicPath {
  #coords: List<Coordinate>;
  #area: Area;
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(
    coords: List<Coordinate>,
    area: Area,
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
    this.#area = area;
    this.#areaFactory = areaFactory;
    this.#segmentFactory = segmentFactory;
    this.#cursorFactory = cursorFactory;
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

  #startCutOverlappingPath(other: MonotonicPath): BoundaryCut | null {
    const candidateArea = this.#area.computeOverlap(
      other.#area.expandTolerance(),
    );
    if (candidateArea === null) {
      return null;
    }
    return new PathStartCutFinder(
      this,
      candidateArea,
      new PathCrossingSearch(this, candidateArea, this.#areaFactory),
      this.#segmentFactory,
    ).resolve()
      ?? BoundaryCut.atIndex(0, this.first());
  }

  toPrimitive() {
    const result = [];

    for (let index = 0; index < this.#coords.length; index++) {
      result.push(this.#coords.get(index).toPrimitive());
    }

    return result;
  }

  findOverlappedPaths(other: MonotonicPath): OverlappingPathCuts[] {
    const startCutA = this.#startCutOverlappingPath(other);
    const startCutB = other.#startCutOverlappingPath(this);
    const iterable = new PathCutsIterable(
      this,
      startCutA,
      other,
      startCutB,
      this.#cursorFactory,
    );
    const overlappingPathCutsBuilder = new OverlappingPathCutsBuilder();

    for (const [cutsA, cutsB] of iterable) {
      overlappingPathCutsBuilder.add(cutsA, cutsB);
    }

    return overlappingPathCutsBuilder.build();
  }
}
