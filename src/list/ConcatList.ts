import type { BaseList } from "./BaseList.ts";
import type { List } from "./List.ts";

export class ConcatList<T> implements List<T> {
  #list: BaseList<T>;
  #headItems: Array<T>;
  #tailItems: Array<T>;

  constructor(list: BaseList<T>, headItems: Array<T>, tailItems: Array<T>) {
    this.#list = list;
    this.#headItems = headItems;
    this.#tailItems = tailItems;
  }

  get length() {
    return this.#headItems.length + this.#list.length + this.#tailItems.length;
  }

  get(index: number): T {
    const headLen = this.#headItems.length;
    if (index < headLen) {
      return this.#headItems[index];
    }

    const listLen = this.#list.length;
    if (index < headLen + listLen) {
      return this.#list.get(index - headLen);
    }

    const tailOffset = index - headLen - listLen;
    return this.#tailItems[tailOffset];
  }

  first() {
    return this.get(0);
  }

  last() {
    return this.get(this.length - 1)
  }

  slice(start: number, end: number) {
    const safeStart = Math.max(0, start);
    const safeEnd = Math.max(safeStart, Math.min(end, this.length));

    const headLen = this.#headItems.length;
    const listLen = this.#list.length;

    const headItems = this.#headItems.slice(safeStart, safeEnd);
    
    const listStart = Math.max(0, Math.min(safeStart - headLen, listLen));
    const listEnd = Math.max(listStart, Math.min(safeEnd - headLen, listLen));
    const list = this.#list.slice(listStart, listEnd);

    const tailStart = Math.max(0, safeStart - headLen - listLen);
    const tailEnd = Math.max(tailStart, safeEnd - headLen - listLen);
    const tailItems = this.#tailItems.slice(tailStart, tailEnd);
    
    return new ConcatList(list, headItems, tailItems)
  }

  prepend(item: T) {
    return new ConcatList(
      this.#list,
      [item, ...this.#headItems],
      this.#tailItems
    );
  }

  append(item: T) {
    return new ConcatList(
      this.#list,
      this.#headItems,
      [...this.#tailItems, item]
    );
  }
}