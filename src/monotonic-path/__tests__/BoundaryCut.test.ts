import { describe, expect, it } from "vitest";
import { CoordinateFactory } from "../../coordinate/CoordinateFactory.ts";
import { BoundaryCut } from "../BoundaryCut.ts";

const coordinateFactory = new CoordinateFactory(6_371_000, 1);

describe("BoundaryCut", () => {
  const one = coordinateFactory.create(1, 0);
  const oneAndHalf = coordinateFactory.create(1.5, 0);
  const two = coordinateFactory.create(2, 0);

  it("orders vertex cuts by their index", () => {
    expect(
      BoundaryCut.atIndex(1, one).compareTo(BoundaryCut.atIndex(2, two)),
    ).toBeLessThan(0);
  });

  it("orders a vertex before a segment that starts at it", () => {
    expect(
      BoundaryCut.atIndex(1, one)
        .compareTo(BoundaryCut.between(1, 2, oneAndHalf, 0.5)),
    ).toBeLessThan(0);
  });

  it("orders two cuts on the same segment by t", () => {
    expect(
      BoundaryCut.between(1, 2, oneAndHalf, 0.2)
        .compareTo(BoundaryCut.between(1, 2, oneAndHalf, 0.8)),
    ).toBeLessThan(0);
  });

  it("considers equal coordinates equal regardless of location", () => {
    expect(
      BoundaryCut.atIndex(1, oneAndHalf)
        .isEqual(BoundaryCut.between(1, 2, oneAndHalf, 0.5)),
    ).toBe(true);
  });
});
