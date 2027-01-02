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
      BoundaryCut.at(one, 1).compareTo(BoundaryCut.at(two, 2)),
    ).toBeLessThan(0);
  });

  it("orders a vertex before a segment that starts at it", () => {
    expect(
      BoundaryCut.at(one, 1)
        .compareTo(BoundaryCut.at(oneAndHalf, 1.5)),
    ).toBeLessThan(0);
  });

  it("orders two cuts on the same segment by position", () => {
    expect(
      BoundaryCut.at(oneAndHalf, 1.2)
        .compareTo(BoundaryCut.at(oneAndHalf, 1.8)),
    ).toBeLessThan(0);
  });

  it("considers equal coordinates equal regardless of location", () => {
    expect(
      BoundaryCut.at(oneAndHalf, 1)
        .isEqual(BoundaryCut.at(oneAndHalf, 1.5)),
    ).toBe(true);
  });
});
