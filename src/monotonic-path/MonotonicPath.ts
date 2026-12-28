import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { List } from "../list/List.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { ReversedList } from "../list/ReversedList.ts";
import { BoundaryCut } from "./BoundaryCut.ts";
import { PathCrossingSearch } from "./PathCrossingSearch.ts";
import { PathStartCutFinder } from "./PathStartCutFinder.ts";

export { BoundaryCut } from "./BoundaryCut.ts";

export class MonotonicPath {
  #coords: List<Coordinate>;
  #area: Area;
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;

  constructor(
    coords: List<Coordinate>,
    area: Area,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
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

  startCutOverlappingPath(other: MonotonicPath): BoundaryCut | null {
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
}
