import { BaseList } from "./BaseList.ts";
import { ConcatList } from "./ConcatList.ts";
import type { List } from "./List.ts";

export class ListFactory<T> {
  create(coords: Array<T>): List<T> {
    return new ConcatList(
      new BaseList(
        coords,
        0,
        coords.length
      ),
      [],
      []
    )
  }
}
