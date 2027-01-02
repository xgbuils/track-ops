import type { PathPiece } from "./PathPiece.ts";

export class PathPiecesIterable implements Iterable<PathPiece> {
  #pieces: PathPiece[];

  constructor(pieces: PathPiece[]) {
    this.#pieces = pieces;
  }

  *[Symbol.iterator](): Generator<PathPiece, void, unknown> {
    yield* this.#pieces;
  }
}
