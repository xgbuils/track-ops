import { describe, expect, it } from "vitest";
import { BaseList } from "../BaseList.ts";
import { ConcatList } from "../ConcatList.ts";

describe("ConcatList", () => {
  const makeList = () =>
    new ConcatList(new BaseList(["b", "c"], 0, 2), ["a"], ["d"]); // ["a", "b", "c", "d"]

  it("computes length and reads elements across head, list, and tail", () => {
    const list = makeList();

    expect(list.length).toBe(4);
    expect(list.first()).toBe("a");
    expect(list.last()).toBe("d");
    expect(list.get(0)).toBe("a");
    expect(list.get(1)).toBe("b");
    expect(list.get(2)).toBe("c");
    expect(list.get(3)).toBe("d");
  });

  it("prepends an item without mutating the original instance", () => {
    const original = makeList();
    const updated = original.prepend("z");

    expect(original.length).toBe(4);
    expect(original.first()).toBe("a");

    expect(updated.length).toBe(5);
    expect(updated.first()).toBe("z");
    expect(updated.get(1)).toBe("a");
    expect(updated.last()).toBe("d");
  });

  it("appends an item without mutating the original instance", () => {
    const original = makeList();
    const updated = original.append("e");

    expect(original.length).toBe(4);
    expect(original.last()).toBe("d");

    expect(updated.length).toBe(5);
    expect(updated.first()).toBe("a");
    expect(updated.get(3)).toBe("d");
    expect(updated.last()).toBe("e");
  });

  it("slices across head, list, and tail boundaries", () => {
    const list = new ConcatList(
      new BaseList([3, 4, 5], 0, 3),
      [1, 2],
      [6, 7]
    ); // [1, 2, 3, 4, 5, 6, 7]

    const sliced = list.slice(1, 6); // [2, 3, 4, 5, 6]

    expect(sliced.length).toBe(5);
    expect(Array.from({ length: sliced.length }, (_, i) => sliced.get(i))).toEqual([
      2, 3, 4, 5, 6,
    ]);
  });

  it("clamps negative and out-of-bounds indices in slice", () => {
    const list = makeList(); // ["a", "b", "c", "d"]

    const clamped = list.slice(-5, 99);
    expect(clamped.length).toBe(4);
    expect(clamped.first()).toBe("a");
    expect(clamped.last()).toBe("d");

    const inverted = list.slice(3, 1);
    expect(inverted.length).toBe(0);
  });

  it("works when headItems and tailItems are empty", () => {
    const list = new ConcatList(new BaseList([10, 20, 30], 0, 3), [], []);

    expect(list.length).toBe(3);
    expect(list.first()).toBe(10);
    expect(list.last()).toBe(30);
    expect(list.get(1)).toBe(20);
  });
});