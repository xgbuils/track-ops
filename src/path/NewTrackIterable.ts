import type { Path } from "./Path.ts";
import type {
  Direction,
  PathReference,
  PieceReplacement,
} from "./PathDecomposition.ts";
import type { PieceSharing } from "./PieceSharing.ts";
import type { PathPiece } from "./PathPiece.ts";

export class NewTrackIterable implements Iterable<PathReference> {
  #trackPieces: PathPiece[];
  #direction: Direction;
  #replacements: PieceReplacement[];
  #sharing: PieceSharing;

  constructor(
    trackPieces: PathPiece[],
    direction: Direction,
    replacements: PieceReplacement[],
    sharing: PieceSharing,
  ) {
    this.#trackPieces = trackPieces;
    this.#direction = direction;
    this.#replacements = replacements;
    this.#sharing = sharing;
  }

  *[Symbol.iterator](): Generator<PathReference, void, unknown> {
    const ordered = this.#direction === "forward"
      ? this.#trackPieces
      : [...this.#trackPieces].reverse();

    for (const piece of ordered) {
      yield this.#referenceFor(piece);
    }
  }

  #referenceFor(piece: PathPiece): PathReference {
    if (!this.#sharing.isShared(piece)) {
      return {
        path: piece.materialize(),
        direction: this.#direction,
      };
    }

    const shared = this.#sharing.sharedWith(piece);
    if (shared === null) {
      return {
        path: piece.materialize(),
        direction: this.#direction,
      };
    }

    const path = this.#isDeletedPath(shared.path())
      ? shared.materialize()
      : shared.path();

    return {
      path,
      direction: this.#directionFor(piece, shared),
    };
  }

  #directionFor(piece: PathPiece, shared: PathPiece): Direction {
    const traversalStart = this.#direction === "forward"
      ? piece.start()
      : piece.end();
    return traversalStart.coord().isEqual(shared.start().coord())
      ? "forward"
      : "reverse";
  }

  #isDeletedPath(path: Path): boolean {
    return this.#replacements.some(({ existing }) => existing === path);
  }
}
