import type { Path } from "./Path.ts";
import { PathCut } from "./PathCut.ts";
import { MappedIterable } from "../iterable/MappedIterable.ts";
import { InsertedPathsIterable } from "./InsertedPathsIterable.ts";
import { NewTrackIterable } from "./NewTrackIterable.ts";
import { PieceSharing } from "./PieceSharing.ts";
import { PathOverlapFinder } from "./PathOverlapFinder.ts";
import { PathPiece } from "./PathPiece.ts";
import { PathPiecesIterable } from "./PathPiecesIterable.ts";
import type { PathDecomposition, Track } from "./PathDecomposition.ts";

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

export class PathDecomposer {
  resolve(track: Track, candidates: Iterable<Path>): PathDecomposition {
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

    const trackPieces = this.#buildPieces(
      trackPath,
      this.#sortCuts(trackPath, trackCuts),
    );
    const replacements: Array<{ existing: Path; pieces: PathPiece[] }> = [];
    const candidatePieces: PathPiece[] = [];

    for (const [candidate, entry] of candidateEntries) {
      const pieces = this.#buildPieces(
        candidate,
        this.#sortCuts(candidate, entry.cuts),
      );
      entry.pieces = pieces;
      candidatePieces.push(...pieces);

      if (pieces.length > 1) {
        replacements.push({ existing: candidate, pieces });
      }
    }

    const sharing = new PieceSharing();
    this.#linkPieces(trackPieces, candidateEntries, links, sharing);

    const allPieces = [...trackPieces, ...candidatePieces];

    return {
      pieces: new PathPiecesIterable(allPieces),
      newTrack: new NewTrackIterable(
        trackPieces,
        direction,
        replacements,
        sharing,
      ),
      deletedPaths: new MappedIterable(replacements, ({ existing }) => existing),
      insertedPaths: new InsertedPathsIterable(
        allPieces,
        trackPieces,
        replacements,
        sharing,
      ),
      replacements: new MappedIterable(
        replacements,
        ({ existing, pieces }) => ({
          existing,
          pieces: pieces.map((piece) => piece.materialize()),
        }),
      ),
    };
  }

  #sortCuts(path: Path, cuts: PathCut[]): PathCut[] {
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

  #buildPieces(path: Path, sortedCuts: PathCut[]): PathPiece[] {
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

  #linkPieces(
    trackPieces: PathPiece[],
    candidateEntries: Map<Path, CandidateEntry>,
    links: Link[],
    sharing: PieceSharing,
  ): void {
    for (const link of links) {
      const trackPiece = this.#findPiece(trackPieces, link.tStart, link.tEnd);
      const candidatePieces = candidateEntries.get(link.candidate)?.pieces ?? [];
      const candidatePiece = this.#findPiece(
        candidatePieces,
        link.eStart,
        link.eEnd,
      );

      if (trackPiece !== null && candidatePiece !== null) {
        sharing.link(trackPiece, candidatePiece);
      }
    }
  }

  #findPiece(
    pieces: PathPiece[],
    start: PathCut,
    end: PathCut,
  ): PathPiece | null {
    return pieces.find((piece) =>
      piece.start().isEqual(start) && piece.end().isEqual(end)
    ) ?? null;
  }
}
