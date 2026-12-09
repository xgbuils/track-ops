import { BaseList } from "./BaseList.ts";
import { ConcatList } from "./ConcatList.ts";

export class ListFactory<T> {
  create(coords: Array<T>) {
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