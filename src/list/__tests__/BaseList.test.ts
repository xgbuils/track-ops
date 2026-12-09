import { describe, expect, it } from "vitest";
import { BaseList } from "../BaseList.ts";

describe("BaseList", () => {
  const coords = ["a", "b", "c", "d", "e"];

  it("exposes length, first, last, and get using offset and length", () => {
    const sub = new BaseList(coords, 1, 3); // ["b", "c", "d"]

    expect(sub.length).toBe(3);
    expect(sub.first()).toBe("b");
    expect(sub.last()).toBe("d");
    expect(sub.get(0)).toBe("b");
    expect(sub.get(1)).toBe("c");
    expect(sub.get(2)).toBe("d");
  });

  it("creates a sublist with slice without mutating the source array", () => {
    const snapshot = [...coords];
    const list = new BaseList(coords, 0, coords.length);
    const sliced = list.slice(1, 4); // ["b", "c", "d"]

    expect(sliced.length).toBe(3);
    expect(sliced.first()).toBe("b");
    expect(sliced.last()).toBe("d");
    expect(sliced.get(1)).toBe("c");
    expect(coords).toEqual(snapshot);
  });

  it("supports chained slices while preserving accumulated offset", () => {
    const list = new BaseList([10, 20, 30, 40, 50, 60], 0, 6);
    const firstSlice = list.slice(1, 5); // [20, 30, 40, 50]
    const secondSlice = firstSlice.slice(1, 3); // [30, 40]

    expect(secondSlice.length).toBe(2);
    expect(secondSlice.get(0)).toBe(30);
    expect(secondSlice.get(1)).toBe(40);
  });

  it("handles an empty list (length 0)", () => {
    const empty = new BaseList<number>([], 0, 0);

    expect(empty.length).toBe(0);
    expect(empty.first()).toBeUndefined();
    expect(empty.last()).toBeUndefined();
    expect(empty.get(0)).toBeUndefined();
  });
});