import type { MonotonicPath } from "./MonotonicPath.ts";

export class MonotonicPathSequence {
  #paths: Array<MonotonicPath>;

  constructor(
    paths: Array<MonotonicPath>,
  ) {
    this.#paths = paths;
  }

  get(index: number): MonotonicPath {
    return this.#paths[index];
  }
}
