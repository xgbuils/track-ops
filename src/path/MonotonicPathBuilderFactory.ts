import type { AreaFactory } from "../area/AreaFactory.ts";
import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { ListFactory } from "../list/ListFactory.ts";
import { MonotonicPathBuilder } from "../monotonic-path/MonotonicPathBuilder.ts";
import type { MonotonicPathCursorFactory } from "../monotonic-path/MonotonicPathCursorFactory.ts";
import type { SegmentFactory } from "../segment/SegmentFactory.ts";

export class MonotonicPathBuilderFactory {
  #listFactory: ListFactory<Coordinate>;
  #areaFactory: AreaFactory;
  #segmentFactory: SegmentFactory;
  #cursorFactory: MonotonicPathCursorFactory;

  constructor(
    listFactory: ListFactory<Coordinate>,
    areaFactory: AreaFactory,
    segmentFactory: SegmentFactory,
    cursorFactory: MonotonicPathCursorFactory,
  ) {
    this.#listFactory = listFactory;
    this.#areaFactory = areaFactory;
    this.#segmentFactory = segmentFactory;
    this.#cursorFactory = cursorFactory;
  }

  create(coord1: Coordinate, coord2: Coordinate): MonotonicPathBuilder {
    return new MonotonicPathBuilder(
      coord1,
      coord2,
      this.#listFactory,
      this.#areaFactory,
      this.#segmentFactory,
      this.#cursorFactory,
    );
  }
}
