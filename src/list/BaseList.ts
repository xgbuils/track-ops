export class BaseList<T> {
  #coords: Array<T>;
  #offset: number;
  #length: number;

  constructor(coords: Array<T>, offset: number, length: number) {
    this.#coords = coords;
    this.#offset = offset;
    this.#length = length;
  }

  get length(): number {
    return this.#length;
  }

  first(): T {
    return this.get(0);
  }

  last(): T {
    return this.get(this.#length - 1)
  }

  get(index: number) {
    return this.#coords[this.#offset + index]
  }

  slice(start: number, end: number) {
    return new BaseList(
      this.#coords,
      this.#offset + start,
      end - start,
    )
  }
}
