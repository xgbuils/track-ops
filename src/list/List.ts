export interface List<T> {
  get length(): number;

  get(index: number): T;

  first(): T;

  last(): T;

  slice(start: number, end: number): List<T>;

  prepend(item: T): List<T>

  append(item: T): List<T>;
}