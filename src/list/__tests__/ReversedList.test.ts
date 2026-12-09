import { describe, expect, it } from "vitest";
import { BaseList } from "../BaseList.ts";
import { ConcatList } from "../ConcatList.ts";
import { ReversedList } from "../ReversedList.ts";

describe("ReversedList", () => {
  const makeReversed = () =>
    new ReversedList(
      new ConcatList(new BaseList(["b", "c"], 0, 2), ["a"], ["d"]) // original: ["a", "b", "c", "d"] -> reversed: ["d", "c", "b", "a"]
    );

  it("reverses length, first, last, and get", () => {
    const reversed = makeReversed();

    expect(reversed.length).toBe(4);
    expect(reversed.first()).toBe("d");
    expect(reversed.last()).toBe("a");
    expect(reversed.get(0)).toBe("d");
    expect(reversed.get(1)).toBe("c");
    expect(reversed.get(2)).toBe("b");
    expect(reversed.get(3)).toBe("a");
  });

  it("prepends to the reversed view by appending to the underlying list", () => {
    const base = new ConcatList(new BaseList([2], 0, 1), [1], [3]); // [1, 2, 3]
    const reversed = new ReversedList(base); // [3, 2, 1]

    const next = reversed.prepend(99); // reversed becomes [99, 3, 2, 1]

    expect(next.first()).toBe(99);
    expect(next.get(1)).toBe(3);
    expect(next.last()).toBe(1);
    expect(base.last()).toBe(3);
  });

  it("appends to the reversed view by prepending to the underlying list", () => {
    const base = new ConcatList(new BaseList([2], 0, 1), [1], [3]); // [1, 2, 3]
    const reversed = new ReversedList(base); // [3, 2, 1]

    const next = reversed.append(0); // reversed becomes [3, 2, 1, 0]

    expect(next.first()).toBe(3);
    expect(next.last()).toBe(0);
    expect(base.first()).toBe(1);
  });

  it("slices the corresponding range in the reversed view", () => {
    // Original: [0, 1, 2, 3, 4] -> Reversed: [4, 3, 2, 1, 0]
    const base = new ConcatList(new BaseList([1, 2, 3], 0, 3), [0], [4]);
    const reversed = new ReversedList(base);

    const sliced = reversed.slice(1, 4); // indices 1..3 of [4, 3, 2, 1, 0] -> [3, 2, 1]

    expect(sliced.length).toBe(3);
    expect(sliced.get(0)).toBe(3);
    expect(sliced.get(1)).toBe(2);
    expect(sliced.get(2)).toBe(1);
  });

  it("supports wrapping another ReversedList", () => {
    const base = new ConcatList(new BaseList(["x", "y"], 0, 2), [], []);
    const doubleReversed = new ReversedList(new ReversedList(base));

    expect(doubleReversed.length).toBe(2);
    expect(doubleReversed.first()).toBe("x");
    expect(doubleReversed.last()).toBe("y");
  });
});
