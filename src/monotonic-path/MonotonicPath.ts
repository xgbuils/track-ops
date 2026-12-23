import type { Area } from "../area/Area.ts";
import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateStep } from "../coordinate/CoordinateStep.ts";
import type { List } from "../list/List.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { ReversedList } from "../list/ReversedList.ts";
import { PathCutFinder } from "./PathCutFinder.ts";
import { PathCrossingSearch } from "./PathCrossingSearch.ts";
import type { PathSection } from "./PathSection.ts";

export { BoundaryCut } from "./BoundaryCut.ts";
export { PathSection } from "./PathSection.ts";

export class MonotonicPath {
  #coords: List<Coordinate>;
  #step: CoordinateStep;
  #area: Area;
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;

  constructor(
    coords: List<Coordinate>,
    step: CoordinateStep,
    area: Area,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
  ) {
    if (coords.length < 2) {
      throw new RangeError("A monotonic path must have at least two coordinates.");
    }
    this.#coords = coords;
    this.#step = step;
    this.#area = area;
    this.#areaFactory = areaFactory;
    this.#segmentFactory = segmentFactory;
  }

  normalize(): MonotonicPath {
    if (this.#step.isNegative()) {
      return new MonotonicPath(
        new ReversedList(this.#coords),
        this.#step.toReversed(),
        this.#area,
        this.#areaFactory,
        this.#segmentFactory,
      );
    }
    return this;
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

  /**
   * @param {Area} area
   * @returns The path boundaries inside the area, or null if they do not intersect.
   *
   * @precondition this.#area.contains(area)
   * @precondition area intersects this path
   * @postcondition start and end delimit the path's portion within area
   */
  findPathCuts(area: Area): PathSection | null {
    if (!this.#area.contains(area)) {
      throw new RangeError("The target area must fit inside the path's area.");
    }
    return new PathCutFinder(
      this,
      area,
      new PathCrossingSearch(this, area, this.#areaFactory),
      this.#segmentFactory,
    ).execute();
  }

  isEqualStep(other: MonotonicPath): boolean {
    return this.#step.isEqual(other.#step);
  }

  getArea(): Area {
    return this.#area;
  }

  toPrimitive() {
    const result = [];

    for (let index = 0; index < this.#coords.length; index++) {
      result.push(this.#coords.get(index).toPrimitive());
    }

    return result;
  }
}
