import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../CoordinateFactory.ts";
import { Segment } from "../Segment.ts";

describe("Segment.project", () => {
  const factory = new CoordinateFactory(6_371_000, 1, 18);

  it("projects a coordinate onto the interior of a spherical segment", () => {
    const segment = new Segment(
      factory.create(-10, 0),
      factory.create(10, 0),
      factory,
    );

    const projection = segment.project(factory.create(0, 5));

    expect(projection?.toPrimitive().longitude).toBeCloseTo(0, 12);
    expect(projection?.toPrimitive().latitude).toBeCloseTo(0, 12);
  });

  it("keeps a coordinate that already lies on the segment", () => {
    const segment = new Segment(
      factory.create(-10, 0),
      factory.create(10, 0),
      factory,
    );

    const projection = segment.project(factory.create(5, 0));

    expect(projection?.toPrimitive().longitude).toBeCloseTo(5, 12);
    expect(projection?.toPrimitive().latitude).toBeCloseTo(0, 12);
  });

  it("returns the original endpoint when the projection lands on an endpoint", () => {
    const start = factory.create(0, 0);
    const end = factory.create(10, 0);
    const segment = new Segment(start, end, factory);

    expect(segment.project(factory.create(0, 5))).toBe(start);
    expect(segment.project(factory.create(10, 5))).toBe(end);
  });

  it("returns null when the projection falls on the segment extension", () => {
    const segment = new Segment(
      factory.create(-10, 0),
      factory.create(10, 0),
      factory,
    );

    expect(segment.project(factory.create(20, 5))).toBeNull();
  });

  it("returns null for a coordinate on the line extension", () => {
    const segment = new Segment(
      factory.create(-10, 0),
      factory.create(10, 0),
      factory,
    );

    expect(segment.project(factory.create(20, 0))).toBeNull();
  });

  it("projects onto a degenerate segment's single point", () => {
    const point = factory.create(3, 4);
    const segment = new Segment(point, point, factory);

    expect(segment.project(factory.create(3, 5))).toBe(point);
  });

  it("projects correctly onto a segment crossing the antimeridian", () => {
    const segment = new Segment(
      factory.create(179, 0),
      factory.create(-179, 0),
      factory,
    );

    const projection = segment.project(factory.create(180, 5));

    expect(projection?.toPrimitive().longitude).toBeCloseTo(180, 12);
    expect(projection?.toPrimitive().latitude).toBeCloseTo(0, 12);
  });
});
