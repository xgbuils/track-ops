import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { MonotonicPath } from "../monotonic-path/MonotonicPath.ts";
import type { MonotonicPathBuilderFactory } from "./MonotonicPathBuilderFactory.ts";
import { MonotonicPathSequenceBuilder } from "./MonotonicPathSequenceBuilder.ts";
import type { PathCut } from "./PathCut.ts";

export class PathSlicer {
  #subpaths: Array<MonotonicPath>;
  #factory: MonotonicPathBuilderFactory;

  constructor(
    subpaths: Array<MonotonicPath>,
    factory: MonotonicPathBuilderFactory,
  ) {
    this.#subpaths = subpaths;
    this.#factory = factory;
  }

  slice(start: PathCut, end: PathCut): MonotonicPath[] {
    if (
      start.subpathIndex() < 0
      || start.subpathIndex() >= this.#subpaths.length
    ) {
      throw new RangeError("Start cut is outside the path.");
    }
    if (
      end.subpathIndex() < 0
      || end.subpathIndex() >= this.#subpaths.length
    ) {
      throw new RangeError("End cut is outside the path.");
    }

    const coordinates: Coordinate[] = [];
    if (start.subpathIndex() === end.subpathIndex()) {
      this.#appendSubpathRange(
        coordinates,
        start.subpathIndex(),
        start,
        end,
      );
    } else {
      this.#appendSubpathRange(coordinates, start.subpathIndex(), start, null);
      for (
        let index = start.subpathIndex() + 1;
        index < end.subpathIndex();
        index++
      ) {
        this.#appendFullSubpath(coordinates, index);
      }
      this.#appendSubpathRange(coordinates, end.subpathIndex(), null, end);
    }

    const [coord1, coord2, ...rest] = coordinates;
    if (coord1 === undefined || coord2 === undefined) {
      throw new RangeError("A path slice must have at least two coordinates.");
    }

    const sequence = new MonotonicPathSequenceBuilder(
      coord1,
      coord2,
      this.#factory,
    );
    for (const coordinate of rest) {
      sequence.add(coordinate);
    }
    return sequence.build();
  }

  #appendSubpathRange(
    coordinates: Coordinate[],
    subpathIndex: number,
    startCut: PathCut | null,
    endCut: PathCut | null,
  ): void {
    if (startCut === null && endCut === null) {
      this.#appendFullSubpath(coordinates, subpathIndex);
      return;
    }

    const subpath = this.#subpaths[subpathIndex];
    const startCoord = startCut === null ? subpath.first() : startCut.coord();
    const endCoord = endCut === null ? subpath.last() : endCut.coord();
    const startLocation = startCut === null
      ? null
      : startCut.boundaryCut().location();
    const endLocation = endCut === null
      ? null
      : endCut.boundaryCut().location();
    const startNextIndex = startLocation === null
      ? 0
      : startLocation.kind === "vertex"
        ? startLocation.index + 1
        : startLocation.afterIndex;
    const endPrevIndex = endLocation === null
      ? subpath.length - 1
      : endLocation.kind === "vertex"
        ? endLocation.index - 1
        : endLocation.beforeIndex;

    const previousStart = coordinates[coordinates.length - 1];
    if (previousStart === undefined || !previousStart.isEqual(startCoord)) {
      coordinates.push(startCoord);
    }
    for (let index = startNextIndex; index <= endPrevIndex; index++) {
      const coordinate = subpath.get(index);
      const previous = coordinates[coordinates.length - 1];
      if (previous === undefined || !previous.isEqual(coordinate)) {
        coordinates.push(coordinate);
      }
    }
    const previousEnd = coordinates[coordinates.length - 1];
    if (previousEnd === undefined || !previousEnd.isEqual(endCoord)) {
      coordinates.push(endCoord);
    }
  }

  #appendFullSubpath(
    coordinates: Coordinate[],
    subpathIndex: number,
  ): void {
    const subpath = this.#subpaths[subpathIndex];
    for (let index = 0; index < subpath.length; index++) {
      const coordinate = subpath.get(index);
      const previous = coordinates[coordinates.length - 1];
      if (previous === undefined || !previous.isEqual(coordinate)) {
        coordinates.push(coordinate);
      }
    }
  }
}
