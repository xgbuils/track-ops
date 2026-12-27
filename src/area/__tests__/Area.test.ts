import { describe, expect, it } from "vitest";
import { Area } from "../Area.ts";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";

describe("Area", () => {
  const EARTH_RADIUS_METERS = 6_371_000;
  const TOLERANCE_METERS = 1_000;
  const factory = new CoordinateFactory(EARTH_RADIUS_METERS, TOLERANCE_METERS);

  const NORTH = 41.5;
  const SOUTH = 41.3;
  const EAST = 2.3;
  const WEST = 2.1;

  const MID_LAT = 41.4;
  const MID_LON = 2.2;

  const WITHIN_TOLERANCE_LAT_OFFSET = 0.005; // ~556m (< 1000m)
  const BEYOND_TOLERANCE_LAT_OFFSET = 0.02;  // ~2.22km (>= 1000m)
  const FAR_EAST_LON = 2.5;                  // ~16.6km east of EAST

  const makeBaseArea = () => new Area(NORTH, SOUTH, EAST, WEST, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);

  it("identifies vertex coordinates with isVertex", () => {
    const area = makeBaseArea();
    const northEast = factory.create(EAST, NORTH);
    const southEast = factory.create(EAST, SOUTH);
    const northWest = factory.create(WEST, NORTH);
    const southWest = factory.create(WEST, SOUTH);
    const center = factory.create(MID_LON, MID_LAT);

    expect(area.isVertex(northEast)).toBe(true);
    expect(area.isVertex(southEast)).toBe(true);
    expect(area.isVertex(northWest)).toBe(true);
    expect(area.isVertex(southWest)).toBe(true);
    expect(area.isVertex(center)).toBe(false);
  });

  it("identifies coordinates within border tolerance with isBorder", () => {
    const area = makeBaseArea();
    const onNorthEdge = factory.create(MID_LON, NORTH);
    const onSouthEdge = factory.create(MID_LON, SOUTH);
    const onEastEdge = factory.create(EAST, MID_LAT);
    const onWestEdge = factory.create(WEST, MID_LAT);
    const nearNorthEdge = factory.create(MID_LON, NORTH + WITHIN_TOLERANCE_LAT_OFFSET);
    const farNorthOfEdge = factory.create(MID_LON, NORTH + BEYOND_TOLERANCE_LAT_OFFSET);
    const alignedWithNorthButBeyondSegment = factory.create(FAR_EAST_LON, NORTH);
    const interior = factory.create(MID_LON, MID_LAT);

    expect(area.isBorder(onNorthEdge)).toBe(true);
    expect(area.isBorder(onSouthEdge)).toBe(true);
    expect(area.isBorder(onEastEdge)).toBe(true);
    expect(area.isBorder(onWestEdge)).toBe(true);
    expect(area.isBorder(nearNorthEdge)).toBe(true);
    expect(area.isBorder(farNorthOfEdge)).toBe(false);
    expect(area.isBorder(alignedWithNorthButBeyondSegment)).toBe(false);
    expect(area.isBorder(interior)).toBe(false);
  });

  it("includes inner points and points within border tolerance", () => {
    const area = makeBaseArea();
    const interior = factory.create(MID_LON, MID_LAT);
    const onNorthEdge = factory.create(MID_LON, NORTH);
    const northEastVertex = factory.create(EAST, NORTH);
    const nearNorthEdge = factory.create(MID_LON, NORTH + WITHIN_TOLERANCE_LAT_OFFSET);
    const farNorthOfEdge = factory.create(MID_LON, NORTH + BEYOND_TOLERANCE_LAT_OFFSET);
    const farEast = factory.create(FAR_EAST_LON, MID_LAT);

    expect(area.includes(interior)).toBe(true);
    expect(area.includes(onNorthEdge)).toBe(true);
    expect(area.includes(northEastVertex)).toBe(true);
    expect(area.includes(nearNorthEdge)).toBe(true);
    expect(area.includes(farNorthOfEdge)).toBe(false);
    expect(area.includes(farEast)).toBe(false);
  });

  it("checks subset inclusion with contains", () => {
    const outer = makeBaseArea();
    const strictlyInner = new Area(41.45, 41.35, 2.25, 2.15, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);
    const sharingNorthBorder = new Area(NORTH, 41.35, 2.25, 2.15, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);
    const extendingNorth = new Area(NORTH + 0.1, 41.35, 2.25, 2.15, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);

    expect(outer.contains(strictlyInner)).toBe(true);
    expect(outer.contains(sharingNorthBorder)).toBe(true);
    expect(outer.contains(outer)).toBe(true);
    expect(outer.contains(extendingNorth)).toBe(false);
    expect(strictlyInner.contains(outer)).toBe(false);
  });

  it("detects overlapping areas and computes the overlap", () => {
    const first = makeBaseArea();
    const shiftedNorthEast = new Area(NORTH + 0.1, MID_LAT, EAST + 0.1, MID_LON, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);
    const insideOverlap = factory.create(2.25, 41.45);
    const outsideOverlap = factory.create(2.15, 41.35);

    expect(first.isOverlapping(shiftedNorthEast)).toBe(true);
    expect(shiftedNorthEast.isOverlapping(first)).toBe(true);

    const overlap = first.computeOverlap(shiftedNorthEast);
    expect(overlap).not.toBeNull();
    expect(overlap!.includes(insideOverlap)).toBe(true);
    expect(overlap!.includes(outsideOverlap)).toBe(false);
  });

  it("returns the shared edge when areas touch on an edge", () => {
    const westArea = makeBaseArea();
    const eastAdjacentArea = new Area(NORTH, SOUTH, FAR_EAST_LON, EAST, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);

    expect(westArea.isOverlapping(eastAdjacentArea)).toBe(true);
    expect(eastAdjacentArea.isOverlapping(westArea)).toBe(true);
    expect(westArea.computeOverlap(eastAdjacentArea)?.toPrimitive()).toEqual({
      north: NORTH,
      south: SOUTH,
      east: EAST,
      west: EAST,
    });
  });

  it("returns a degenerate horizontal overlap", () => {
    const horizontalArea = new Area(
      MID_LAT,
      MID_LAT,
      2.4,
      2.0,
      EARTH_RADIUS_METERS,
      TOLERANCE_METERS,
      factory,
    );
    const overlap = makeBaseArea().computeOverlap(horizontalArea);

    expect(overlap?.toPrimitive()).toEqual({
      north: MID_LAT,
      south: MID_LAT,
      east: EAST,
      west: WEST,
    });
  });

  it("returns a degenerate vertical overlap", () => {
    const verticalArea = new Area(
      41.7,
      41.1,
      MID_LON,
      MID_LON,
      EARTH_RADIUS_METERS,
      TOLERANCE_METERS,
      factory,
    );
    const overlap = makeBaseArea().computeOverlap(verticalArea);

    expect(overlap?.toPrimitive()).toEqual({
      north: NORTH,
      south: SOUTH,
      east: MID_LON,
      west: MID_LON,
    });
  });

  it("returns a point when areas only touch at a corner", () => {
    const northeastAdjacent = new Area(
      42,
      NORTH,
      3,
      EAST,
      EARTH_RADIUS_METERS,
      TOLERANCE_METERS,
      factory,
    );
    const overlap = makeBaseArea().computeOverlap(northeastAdjacent);

    expect(makeBaseArea().isOverlapping(northeastAdjacent)).toBe(true);
    expect(overlap?.toPrimitive()).toEqual({
      north: NORTH,
      south: NORTH,
      east: EAST,
      west: EAST,
    });
  });

  it("returns null from computeOverlap when areas do not overlap", () => {
    const first = makeBaseArea();
    const disjoint = new Area(42.0, 41.8, 3.0, 2.8, EARTH_RADIUS_METERS, TOLERANCE_METERS, factory);

    expect(first.isOverlapping(disjoint)).toBe(false);
    expect(first.computeOverlap(disjoint)).toBeNull();
  });

});
