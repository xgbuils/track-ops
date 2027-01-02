import type { Path } from "./Path.ts";
import type { PieceReplacement } from "./PathDecomposition.ts";
import type { PieceSharing } from "./PieceSharing.ts";
import type { PathPiece } from "./PathPiece.ts";

export class InsertedPathsIterable implements Iterable<Path> {
  #pieces: PathPiece[];
  #trackPieces: PathPiece[];
  #replacements: PieceReplacement[];
  #sharing: PieceSharing;

  constructor(
    pieces: PathPiece[],
    trackPieces: PathPiece[],
    replacements: PieceReplacement[],
    sharing: PieceSharing,
  ) {
    this.#pieces = pieces;
    this.#trackPieces = trackPieces;
    this.#replacements = replacements;
    this.#sharing = sharing;
  }

  *[Symbol.iterator](): Generator<Path, void, unknown> {
    for (const piece of this.#pieces) {
      if (this.#isInsertedPiece(piece)) {
        yield piece.materialize();
      }
    }
  }

  #isInsertedPiece(piece: PathPiece): boolean {
    return (this.#trackPieces.includes(piece) && !this.#sharing.isShared(piece))
      || this.#replacements.some(({ existing }) => existing === piece.path());
  }
}
