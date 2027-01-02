export class MappedIterable<Source, Target> implements Iterable<Target> {
  #source: Iterable<Source>;
  #project: (item: Source) => Target;

  constructor(source: Iterable<Source>, project: (item: Source) => Target) {
    this.#source = source;
    this.#project = project;
  }

  *[Symbol.iterator](): Generator<Target, void, unknown> {
    for (const item of this.#source) {
      yield this.#project(item);
    }
  }
}
