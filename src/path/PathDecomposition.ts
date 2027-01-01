import type { Path } from "./Path.ts";
import type { PathPiece } from "./PathPiece.ts";

export type Direction = "forward" | "reverse";

export type PathReference = {
  path: Path;
  direction: Direction;
};

export type Track = {
  references: PathReference[];
};

export class PathDecomposition implements Iterable<PathPiece> {
  #pieces: PathPiece[];
  #trackPieces: PathPiece[];
  #direction: Direction;
  #replacements: Array<{ existing: Path; pieces: PathPiece[] }>;

  constructor(
    pieces: PathPiece[],
    trackPieces: PathPiece[],
    direction: Direction,
    replacements: Array<{ existing: Path; pieces: PathPiece[] }>,
  ) {
    this.#pieces = pieces;
    this.#trackPieces = trackPieces;
    this.#direction = direction;
    this.#replacements = replacements;
  }

  *[Symbol.iterator](): Generator<PathPiece, void, unknown> {
    yield* this.#pieces;
  }

  *newTrack(): Generator<PathReference, void, unknown> {
    const ordered = this.#direction === "forward"
      ? this.#trackPieces
      : [...this.#trackPieces].reverse();

    for (const piece of ordered) {
      yield this.#referenceFor(piece);
    }
  }

  *deletedPaths(): Generator<Path, void, unknown> {
    for (const { existing } of this.#replacements) {
      yield existing;
    }
  }

  *insertedPaths(): Generator<Path, void, unknown> {
    for (const piece of this.#pieces) {
      if (this.#isInsertedPiece(piece)) {
        yield piece.materialize();
      }
    }
  }

  *replacements(): Generator<{ existing: Path; pieces: Path[] }, void, unknown> {
    for (const { existing, pieces } of this.#replacements) {
      yield {
        existing,
        pieces: pieces.map((piece) => piece.materialize()),
      };
    }
  }

  #referenceFor(piece: PathPiece): PathReference {
    if (!piece.isShared()) {
      return {
        path: piece.materialize(),
        direction: this.#direction,
      };
    }

    const shared = piece.sharedWith();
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

  #isInsertedPiece(piece: PathPiece): boolean {
    return (this.#trackPieces.includes(piece) && !piece.isShared())
      || this.#replacements.some(({ existing }) => existing === piece.path());
  }

  #isDeletedPath(path: Path): boolean {
    return this.#replacements.some(({ existing }) => existing === path);
  }
}
