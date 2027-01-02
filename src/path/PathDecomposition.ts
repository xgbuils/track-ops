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

export type PieceReplacement = {
  existing: Path;
  pieces: PathPiece[];
};

export type PathReplacement = {
  existing: Path;
  pieces: Path[];
};

export type PathDecomposition = {
  pieces: Iterable<PathPiece>;
  newTrack: Iterable<PathReference>;
  deletedPaths: Iterable<Path>;
  insertedPaths: Iterable<Path>;
  replacements: Iterable<PathReplacement>;
};
