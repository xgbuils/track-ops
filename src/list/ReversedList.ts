import type { List } from "./List.ts";

export class ReversedList<T> implements List<T> {
  #list: List<T>;

  constructor(list: List<T>) {
    this.#list = list;
  }

  get length() {
    return this.#list.length;
  }

  first() {
    return this.#list.last();
  }

  last() {
    return this.#list.first();
  }

  get(index: number) {
    return this.#list.get(this.length - index - 1);
  }

  slice(start: number, end: number) {
    const length = this.#list.length;
    return new ReversedList(this.#list.slice(length - end, length - start));
  }

  append(item: T) {
    return new ReversedList(this.#list.prepend(item));
  }

  prepend(item: T) {
    return new ReversedList(this.#list.append(item));
  }
}