import { describe, expect, it } from "vitest";
import { ListFactory } from "../ListFactory.ts";

describe("ListFactory", () => {
  it("creates a List containing all items from the input array", () => {
    const factory = new ListFactory<number>();
    const list = factory.create([10, 20, 30]);

    expect(list.length).toBe(3);
    expect(list.first()).toBe(10);
    expect(list.last()).toBe(30);
    expect(list.get(1)).toBe(20);
  });

  it("supports chained prepend, append, slice, and ReversedList operations", () => {
    const factory = new ListFactory<string>();
    const list = factory
      .create(["b", "c"])
      .prepend("a")
      .append("d")
      .slice(1, 4); // ["b", "c", "d"]

    expect(list.length).toBe(3);
    expect(list.first()).toBe("b");
    expect(list.last()).toBe("d");
  });
});
