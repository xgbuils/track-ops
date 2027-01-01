import type { Path } from "./Path.ts";
import type { PathCut } from "./PathCut.ts";

export class PathPiece {
  #path: Path;
  #start: PathCut;
  #end: PathCut;
  #sharedWith: PathPiece | null;
  #materialized: Path | null = null;

  constructor(path: Path, start: PathCut, end: PathCut) {
    this.#path = path;
    this.#start = start;
    this.#end = end;
    this.#sharedWith = null;
  }

  path(): Path {
    return this.#path;
  }

  start(): PathCut {
    return this.#start;
  }

  end(): PathCut {
    return this.#end;
  }

  sharedWith(): PathPiece | null {
    return this.#sharedWith;
  }

  isShared(): boolean {
    return this.#sharedWith !== null;
  }

  materialize(): Path {
    if (this.#materialized === null) {
      this.#materialized = this.#path.slice(this.#start, this.#end);
    }
    return this.#materialized;
  }

  linkWith(other: PathPiece): void {
    this.#sharedWith = other;
  }
}
