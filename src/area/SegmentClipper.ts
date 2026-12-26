import type { Coordinate } from "../coordinate/Coordinate.ts";

export type Bounds = {
  north: number;
  south: number;
  east: number;
  west: number;
};

export class SegmentClipper {
  #bounds: Bounds;

  constructor(bounds: Bounds) {
    this.#bounds = bounds;
  }

  resolve(
    start: Coordinate,
    end: Coordinate,
  ): { start: Coordinate; end: Coordinate } | null {
    const first = start.toPrimitive();
    const { longitudeDiff, latitudeDiff } = start.diff(end).toPrimitive();
    let startParameter = 0;
    let endParameter = 1;

    const constraints = [
      [-longitudeDiff, first.longitude - this.#bounds.west],
      [longitudeDiff, this.#bounds.east - first.longitude],
      [-latitudeDiff, first.latitude - this.#bounds.south],
      [latitudeDiff, this.#bounds.north - first.latitude],
    ];

    for (const [direction, distance] of constraints) {
      if (direction === 0) {
        if (distance < 0) return null;
        continue;
      }

      const parameter = distance / direction;
      if (direction < 0) {
        startParameter = Math.max(startParameter, parameter);
      } else {
        endParameter = Math.min(endParameter, parameter);
      }
      if (startParameter > endParameter) return null;
    }

    if (startParameter === endParameter) {
      const point = start.toward(end, startParameter);
      return { start: point, end: point };
    }

    return {
      start: start.toward(end, startParameter),
      end: start.toward(end, endParameter),
    };
  }
}
