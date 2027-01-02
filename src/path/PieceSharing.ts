import type { PathPiece } from "./PathPiece.ts";

export class PieceSharing {
  #sharedWith = new Map<PathPiece, PathPiece>();

  link(first: PathPiece, second: PathPiece): void {
    this.#sharedWith.set(first, second);
    this.#sharedWith.set(second, first);
  }

  isShared(piece: PathPiece): boolean {
    return this.#sharedWith.has(piece);
  }

  sharedWith(piece: PathPiece): PathPiece | null {
    return this.#sharedWith.get(piece) ?? null;
  }
}
