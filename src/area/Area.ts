import type { Coordinate } from "../coordinate/Coordinate.ts";
import type { CoordinateFactory } from "../coordinate/CoordinateFactory.ts";
import { Angle } from "../spheric-geometry/Angle.ts";
import { SegmentClipper } from "./SegmentClipper.ts";

function toPosition(coord: Coordinate) {
  return coord.toPrimitive();
}

function longitudeSpanForAngularDistance(
  latitude: number,
  angularDistance: number,
): number {
  const latitudeRadians = Angle.toRadians(latitude);
  const ratio = Math.sin(angularDistance) / Math.cos(latitudeRadians);
  return ratio >= 1 ? Math.PI : Math.asin(ratio);
}

export class Area {
  #north: number;
  #south: number;
  #east: number;
  #west: number;
  #radius: number;
  #tolerance: number;
  #vertices: Coordinate[];
  #coordinateFactory: CoordinateFactory;
  #clipper: SegmentClipper;

  constructor(
    north: number,
    south: number,
    east: number,
    west: number,
    radius: number,
    tolerance: number,
    coordinateFactory: CoordinateFactory
  ) {
    this.#north = north;
    this.#south = south;
    this.#east = east;
    this.#west = west;
    this.#radius = radius;
    this.#tolerance = tolerance;
    this.#vertices = [
      coordinateFactory.create(this.#east, this.#north),
      coordinateFactory.create(this.#east, this.#south),
      coordinateFactory.create(this.#west, this.#north),
      coordinateFactory.create(this.#west, this.#south),
    ];
    this.#coordinateFactory = coordinateFactory;
    this.#clipper = new SegmentClipper({ north, south, east, west });
  }

  isVertex(coord: Coordinate) {
    return this.#vertices.some((vertex) => coord.isEqual(vertex));
  }

  #clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  isBorder(coord: Coordinate) {
    const { longitude, latitude } = toPosition(coord);
    const clampedLongitude = this.#clamp(longitude, this.#west, this.#east);
    const clampedLatitude = this.#clamp(latitude, this.#south, this.#north);

    const northProjection = this.#coordinateFactory.create(clampedLongitude, this.#north);
    const southProjection = this.#coordinateFactory.create(clampedLongitude, this.#south);
    const eastProjection = this.#coordinateFactory.create(this.#east, clampedLatitude);
    const westProjection = this.#coordinateFactory.create(this.#west, clampedLatitude);

    return [northProjection, southProjection, eastProjection, westProjection].some(
      (cross) => cross.isEqual(coord)
    );
  }

  expandTolerance(): Area {
    const midpointLatitude = (this.#north + this.#south) / 2;
    const toleranceRadians = this.#tolerance / this.#radius;
    const latitudeMargin = Angle.toDegrees(toleranceRadians);
    const longitudeMargin = Angle.toDegrees(
      longitudeSpanForAngularDistance(midpointLatitude, toleranceRadians),
    );
    return this.#areaAt(
      this.#north + latitudeMargin,
      this.#south - latitudeMargin,
      this.#east + longitudeMargin,
      this.#west - longitudeMargin
    )
  }

  #isInner(coord: Coordinate) {
    const { longitude, latitude } = toPosition(coord);
    return latitude <= this.#north && latitude >= this.#south
      && longitude <= this.#east && longitude >= this.#west;
  }

  includes(coord: Coordinate) {
    return this.#isInner(coord) || this.isBorder(coord);
  }

  contains(area: Area) {
    return this.#isInner(this.#coordinateFactory.create(area.#west, area.#south)) 
      && this.#isInner(this.#coordinateFactory.create(area.#east, area.#north));
  }

  computeOverlap(area: Area): Area | null {
    if (this.isOverlapping(area)) {
      return this.#areaAt(
        Math.min(this.#north, area.#north),
        Math.max(this.#south, area.#south),
        Math.min(this.#east, area.#east),
        Math.max(this.#west, area.#west)
      )
    }
    return null;
  }

  isOverlapping(area: Area) {
    return this.#north >= area.#south && this.#east >= area.#west
      && area.#north >= this.#south && area.#east >= this.#west;
  }

  toPrimitive() {
    return {
      north: this.#north,
      south: this.#south,
      east: this.#east,
      west: this.#west,
    };
  }

  clipSegment(
    start: Coordinate,
    end: Coordinate,
  ): { start: Coordinate; end: Coordinate } | null {
    return this.#clipper.resolve(start, end);
  }

  #areaAt(
    north: number,
    south: number,
    east: number,
    west: number,
  ) {
    return new Area(
      north,
      south,
      east,
      west,
      this.#radius,
      this.#tolerance,
      this.#coordinateFactory
    );
  }
}
