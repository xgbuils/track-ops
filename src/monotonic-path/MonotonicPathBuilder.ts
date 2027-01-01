import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateStep } from "../coordinate/CoordinateStep.ts";
import type { ListFactory } from "../list/ListFactory.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";
import { MonotonicPath } from "./MonotonicPath.ts";
import type { MonotonicPathCursorFactory } from "./MonotonicPathCursorFactory.ts";

export class MonotonicPathBuilder {
  #lastCoord: Coordinate;
  #coords: Array<Coordinate>;
  #step: CoordinateStep;
  #areaFactory: AreaFactory;
  #listFactory: ListFactory<Coordinate>;
  #segmentFactory: SegmentFactory;
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(
    coord1: Coordinate,
    coord2: Coordinate,
    listFactory: ListFactory<Coordinate>,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    this.#step = coord1.diff(coord2).toStep();
    this.#lastCoord = coord2;
    this.#coords = [coord1, coord2];
    this.#areaFactory = areaFactory;
    this.#listFactory = listFactory;
    this.#segmentFactory = segmentFactory;
    this.#cursorFactory = cursorFactory;
  }

  add(coord: Coordinate): boolean {
    if (!this.#isValidCoord(coord)) {
      return false;
    }

    this.#coords.push(coord);
    this.#lastCoord = coord;
    return true;
  }

  build() {
    return new MonotonicPath(
      this.#listFactory.create(this.#coords),
      this.#areaFactory,
      this.#segmentFactory,
      this.#cursorFactory
    );
  }

  #isValidCoord(coord: Coordinate): boolean {
    const step = this.#lastCoord.diff(coord).toStep();
    return step.isEqual(this.#step);
  }
}
