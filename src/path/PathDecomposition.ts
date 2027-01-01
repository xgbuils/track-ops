import type { Path } from "./Path.ts";
import { PathCut } from "./PathCut.ts";
import { PathOverlapFinder } from "./PathOverlapFinder.ts";
import { PathPiece } from "./PathPiece.ts";

export type Direction = "forward" | "reverse";

export type PathReference = {
  path: Path;
  direction: Direction;
};

export type Track = {
  references: PathReference[];
};

type Link = {
  candidate: Path;
  tStart: PathCut;
  tEnd: PathCut;
  eStart: PathCut;
  eEnd: PathCut;
};

type CandidateEntry = {
  cuts: PathCut[];
  pieces: PathPiece[];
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

export function decompose(
  track: Track,
  candidates: Iterable<Path>,
): PathDecomposition {
  if (track.references.length !== 1) {
    throw new RangeError(
      "decompose expects a track with a single path reference.",
    );
  }

  const [trackReference] = track.references;
  const trackPath = trackReference.path;
  const direction = trackReference.direction;
  const finder = new PathOverlapFinder();

  const trackCuts: PathCut[] = [];
  const links: Link[] = [];
  const candidateEntries = new Map<Path, CandidateEntry>();

  for (const candidate of candidates) {
    const result = finder.resolve(trackPath, candidate);
    if (result.overlaps.length === 0) {
      continue;
    }

    const candidateCuts: PathCut[] = [];
    for (const overlap of result.overlaps) {
      for (const [sectionT, sectionE] of overlap.cuts) {
        const tStart = new PathCut(overlap.subpathA, sectionT.start());
        const tEnd = new PathCut(overlap.subpathA, sectionT.end());
        const eStart = new PathCut(overlap.subpathB, sectionE.start());
        const eEnd = new PathCut(overlap.subpathB, sectionE.end());

        trackCuts.push(tStart, tEnd);
        candidateCuts.push(eStart, eEnd);
        links.push({ candidate, tStart, tEnd, eStart, eEnd });
      }
    }

    candidateEntries.set(candidate, { cuts: candidateCuts, pieces: [] });
  }

  const trackPieces = buildPieces(trackPath, sortCuts(trackPath, trackCuts));
  const replacements: Array<{ existing: Path; pieces: PathPiece[] }> = [];
  const candidatePieces: PathPiece[] = [];

  for (const [candidate, entry] of candidateEntries) {
    const pieces = buildPieces(candidate, sortCuts(candidate, entry.cuts));
    entry.pieces = pieces;
    candidatePieces.push(...pieces);

    if (pieces.length > 1) {
      replacements.push({ existing: candidate, pieces });
    }
  }

  linkPieces(trackPieces, candidateEntries, links);

  return new PathDecomposition(
    [...trackPieces, ...candidatePieces],
    trackPieces,
    direction,
    replacements,
  );
}

function sortCuts(path: Path, cuts: PathCut[]): PathCut[] {
  const unique: PathCut[] = [];
  for (const cut of cuts) {
    if (!unique.some((existing) => existing.isEqual(cut))) {
      unique.push(cut);
    }
  }

  return unique.sort((first, second) =>
    first.subpathIndex() - second.subpathIndex()
    || path.cutPosition(first) - path.cutPosition(second)
  );
}

function buildPieces(path: Path, sortedCuts: PathCut[]): PathPiece[] {
  const boundaries: PathCut[] = [path.firstCut()];
  for (const cut of sortedCuts) {
    if (!boundaries[boundaries.length - 1].isEqual(cut)) {
      boundaries.push(cut);
    }
  }
  if (!boundaries[boundaries.length - 1].isEqual(path.lastCut())) {
    boundaries.push(path.lastCut());
  }

  const pieces: PathPiece[] = [];
  for (let index = 0; index < boundaries.length - 1; index++) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    if (!start.isEqual(end) && !start.coord().isEqual(end.coord())) {
      pieces.push(new PathPiece(path, start, end));
    }
  }
  return pieces;
}

function linkPieces(
  trackPieces: PathPiece[],
  candidateEntries: Map<Path, CandidateEntry>,
  links: Link[],
): void {
  for (const link of links) {
    const trackPiece = findPiece(trackPieces, link.tStart, link.tEnd);
    const candidatePieces = candidateEntries.get(link.candidate)?.pieces ?? [];
    const candidatePiece = findPiece(candidatePieces, link.eStart, link.eEnd);

    if (trackPiece !== null && candidatePiece !== null) {
      trackPiece.linkWith(candidatePiece);
      candidatePiece.linkWith(trackPiece);
    }
  }
}

function findPiece(
  pieces: PathPiece[],
  start: PathCut,
  end: PathCut,
): PathPiece | null {
  return pieces.find((piece) =>
    piece.start().isEqual(start) && piece.end().isEqual(end)
  ) ?? null;
}
