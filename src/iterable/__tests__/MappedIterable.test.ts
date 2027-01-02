import { describe, expect, it } from "vitest";
import { MappedIterable } from "../MappedIterable.ts";

describe("MappedIterable", () => {
  it("projects each source item", () => {
    const mapped = new MappedIterable([1, 2, 3], (item) => item * 2);

    expect([...mapped]).toEqual([2, 4, 6]);
  });

  it("can be iterated more than once", () => {
    const mapped = new MappedIterable([1, 2], (item) => item + 1);

    expect([...mapped]).toEqual([2, 3]);
    expect([...mapped]).toEqual([2, 3]);
  });
});
