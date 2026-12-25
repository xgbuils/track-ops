import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractSymbols } from "./extractor.ts";

type Verdict = "ok" | "rename" | "split_responsibility";

interface Evaluation {
  score: number;
  verdict: Verdict;
  reasons: string[];
  suggestedName: string | null;
  suggestedNameReasons: string[];
}

function ok(score: number, reasons: string[]): Evaluation {
  return { score, verdict: "ok", reasons, suggestedName: null, suggestedNameReasons: [] };
}

function rename(
  score: number,
  reasons: string[],
  suggestedName: string,
  suggestedNameReasons: string[],
): Evaluation {
  return { score, verdict: "rename", reasons, suggestedName, suggestedNameReasons };
}

type FileEvaluation = { class: Evaluation; methods: Record<string, Evaluation> };

const evaluations: Record<string, FileEvaluation> = {
  "src/area/Area.ts": {
    class: ok(0.95, ["Represents an axis-aligned area; the name is exact"]),
    methods: {
      "#clamp": ok(0.9, ["Clamps a value into a range"]),
      "#isInner": ok(0.9, ["Predicate for being strictly inside"]),
      "clipSegment": ok(0.9, ["Clips a segment against the area"]),
      "computeOverlap": ok(0.9, ["Computes the overlap area; verb matches the new construction"]),
      "contains": ok(0.9, ["Checks whether another area fits inside"]),
      "includes": ok(0.8, ["Checks point membership; 'includes' is a bit generic"]),
      "isBorder": ok(0.9, ["Predicate for being on the border"]),
      "isOverlapping": ok(0.8, ["Correct, though 'overlaps' would be shorter"]),
      "isVertex": ok(0.9, ["Predicate for being a corner vertex"]),
      "toPrimitive": ok(0.9, ["Converts to a plain object"]),
    },
  },
  "src/area/AreaBuilder.ts": {
    class: ok(0.9, ["Builds an area incrementally"]),
    methods: {
      "add": ok(0.85, ["Adds a coordinate to the bounding box"]),
      "build": ok(0.9, ["Produces the finished area"]),
    },
  },
  "src/area/AreaFactory.ts": {
    class: ok(0.9, ["Creates areas from two coordinates"]),
    methods: { "create": ok(0.9, ["Creates an area"]) },
  },
  "src/area/SegmentClipper.ts": {
    class: ok(0.9, ["Clips segments to bounds"]),
    methods: {
      "clip": rename(
        0.7,
        ["redundant with Clipper; a single-method class should use resolve"],
        "resolve",
        ["returns a value; the class name already says Clipper"],
      ),
    },
  },
  "src/area/ToleranceAreaFactory.ts": {
    class: ok(0.85, ["Area factory that applies tolerance; name is specific"]),
    methods: { "create": ok(0.9, ["Creates a tolerance-expanded area"]) },
  },
  "src/coordinate/Coordinate.ts": {
    class: ok(0.95, ["A geographic coordinate; exact"]),
    methods: {
      "#coordinateAt": ok(0.9, ["Builds a coordinate at a position"]),
      "angularTolerance": ok(0.75, ["Reads like a field but is a method; acceptable"]),
      "diff": ok(0.9, ["Computes the difference to another coordinate"]),
      "distance": ok(0.9, ["Computes distance"]),
      "isEqual": ok(0.9, ["Equality predicate"]),
      "max": ok(0.8, ["Coordinate-wise maximum"]),
      "midpointWith": ok(0.9, ["Midpoint with another coordinate"]),
      "min": ok(0.8, ["Coordinate-wise minimum"]),
      "projectToSegment": ok(0.9, ["Projects onto a segment"]),
      "toPrimitive": ok(0.9, ["Converts to a plain object"]),
      "toString": ok(0.9, ["String representation"]),
      "toward": ok(0.9, ["Point toward another coordinate"]),
    },
  },
  "src/coordinate/CoordinateDiff.ts": {
    class: ok(0.9, ["Difference between coordinates"]),
    methods: {
      "isFirstQuadrant": ok(0.9, ["Predicate for first quadrant"]),
      "toPrimitive": ok(0.9, ["Converts to a plain object"]),
      "toSign": ok(0.8, ["Converts to a sign step; terse but clear"]),
      "toStep": ok(0.9, ["Converts to a step"]),
    },
  },
  "src/coordinate/CoordinateFactory.ts": {
    class: ok(0.9, ["Creates coordinates"]),
    methods: {
      "create": ok(0.9, ["Creates a coordinate"]),
      "createFromUnitVector": ok(0.9, ["Creates from a unit vector"]),
    },
  },
  "src/coordinate/CoordinateStep.ts": {
    class: ok(0.9, ["A coordinate step direction"]),
    methods: {
      "#isMotionless": ok(0.9, ["Predicate for a zero step"]),
      "isEqual": ok(0.9, ["Equality predicate"]),
      "isFirstQuadrantStep": ok(0.85, ["Predicate for first quadrant direction"]),
      "isNegative": ok(0.9, ["Predicate for negative direction"]),
      "isParallel": ok(0.9, ["Parallel predicate"]),
      "toReversed": ok(0.9, ["Reversed direction"]),
    },
  },
  "src/list/BaseList.ts": {
    class: ok(0.85, ["Base implementation of List"]),
    methods: {
      "first": ok(0.9, ["First element"]),
      "get": ok(0.9, ["Element by index"]),
      "last": ok(0.9, ["Last element"]),
      "slice": ok(0.9, ["Sub-list"]),
    },
  },
  "src/list/ConcatList.ts": {
    class: ok(0.85, ["Concatenation of lists"]),
    methods: {
      "append": ok(0.9, ["Appends an item"]),
      "first": ok(0.9, ["First element"]),
      "get": ok(0.9, ["Element by index"]),
      "last": ok(0.9, ["Last element"]),
      "prepend": ok(0.9, ["Prepends an item"]),
      "slice": ok(0.9, ["Sub-list"]),
    },
  },
  "src/list/List.ts": {
    class: ok(0.95, ["Abstract list interface; exact"]),
    methods: {},
  },
  "src/list/ListFactory.ts": {
    class: ok(0.9, ["Creates lists"]),
    methods: { "create": ok(0.9, ["Creates a list"]) },
  },
  "src/list/ReversedList.ts": {
    class: ok(0.9, ["Reversed view of a list"]),
    methods: {
      "append": ok(0.9, ["Appends an item"]),
      "first": ok(0.9, ["First element"]),
      "get": ok(0.9, ["Element by index"]),
      "last": ok(0.9, ["Last element"]),
      "prepend": ok(0.9, ["Prepends an item"]),
      "slice": ok(0.9, ["Sub-list"]),
    },
  },
  "src/monotonic-path/BoundaryCut.ts": {
    class: ok(0.9, ["A cut at the path boundary"]),
    methods: {
      "atIndex": ok(0.9, ["Cut at a vertex index"]),
      "between": ok(0.75, ["Terse; 'betweenIndices' would be clearer"]),
      "coord": ok(0.9, ["Returns the cut coordinate"]),
      "location": ok(0.9, ["Returns the cut location"]),
    },
  },
  "src/monotonic-path/MonotonicPath.ts": {
    class: ok(0.95, ["A monotonic path; exact"]),
    methods: {
      "findPathCuts": ok(0.9, ["Finds the cuts inside an area"]),
      "first": ok(0.9, ["First coordinate"]),
      "get": ok(0.9, ["Coordinate by index"]),
      "getArea": ok(0.85, ["Returns the path area"]),
      "isEqualStep": ok(0.9, ["Step equality predicate"]),
      "last": ok(0.9, ["Last coordinate"]),
      "normalize": ok(0.9, ["Normalizes direction"]),
      "toPrimitive": ok(0.9, ["Converts to a plain array"]),
    },
  },
  "src/monotonic-path/MonotonicPathBuilder.ts": {
    class: ok(0.9, ["Builds a monotonic path incrementally"]),
    methods: {
      "#isValidCoord": ok(0.9, ["Validates a coordinate step"]),
      "add": ok(0.85, ["Adds a coordinate to the path"]),
      "build": ok(0.9, ["Produces the finished path"]),
    },
  },
  "src/monotonic-path/MonotonicPathCursor.ts": {
    class: ok(0.85, ["Cursor over path segments"]),
    methods: {
      "#cutAtCoordinate": ok(0.9, ["Builds a cut for a coordinate"]),
      "advance": ok(0.9, ["Advances to the next segment"]),
      "compareEndWith": ok(0.7, ["Awkward phrasing but describes the comparison"]),
      "cutsAtSegment": ok(0.85, ["Builds cuts for a segment"]),
      "toSegment": ok(0.9, ["Returns the current segment"]),
    },
  },
  "src/monotonic-path/MonotonicPathCursorFactory.ts": {
    class: ok(0.9, ["Creates cursors from a path and a cut"]),
    methods: { "create": ok(0.9, ["Creates a cursor"]) },
  },
  "src/monotonic-path/MonoliticPathSequence.ts": {
    class: ok(0.7, ["Sequence of paths; thin wrapper but name is right"]),
    methods: { "get": ok(0.9, ["Path by index"]) },
  },
  "src/monotonic-path/OverlappedPathFinder.ts": {
    class: ok(0.8, ["Finds overlapping cuts between two paths"]),
    methods: {
      "#expandArea": ok(0.85, ["Expands an area by tolerance"]),
      "findOverlappingPathCuts": rename(
        0.7,
        ["redundant with the Finder noun; a single-method class should use resolve"],
        "resolve",
        ["returns a value; resolve avoids repeating Finder"],
      ),
    },
  },
  "src/monotonic-path/OverlappingPathCutsBuilder.ts": {
    class: ok(0.9, ["Builds overlapping cut pairs"]),
    methods: {
      "#push": ok(0.8, ["Internal push; fine"]),
      "add": ok(0.8, ["Adds a pair of overlapping cuts"]),
      "build": ok(0.9, ["Produces the finished list"]),
    },
  },
  "src/monotonic-path/PathCrossingSearch.ts": {
    class: ok(0.9, ["Searches where the path crosses the area"]),
    methods: {
      "#overlapsArea": ok(0.9, ["Checks bounding-box overlap with the area"]),
      "findBoundaryIndices": ok(0.9, ["Finds the exact boundary indices"]),
      "findCutCandidate": ok(0.9, ["Finds an inside vertex or crossing segment"]),
    },
  },
  "src/monotonic-path/PathCutFinder.ts": {
    class: ok(0.75, ["Entry point that returns cuts; Finder is acceptable"]),
    methods: {
      "#cutsFromInsideIndex": ok(0.85, ["Cuts starting from an inside index"]),
      "#cutsOnSegment": ok(0.9, ["Cuts on a specific segment"]),
      "execute": rename(
        0.6,
        [
          "returns a value, so it should use resolve, not execute",
          "find would repeat the Finder noun",
        ],
        "resolve",
        ["single-method class returning a value; resolve avoids repeating Finder"],
      ),
    },
  },
  "src/monotonic-path/PathSection.ts": {
    class: ok(0.9, ["A section of a path inside an area"]),
    methods: {
      "continuesWith": ok(0.9, ["Checks continuity with the next section"]),
      "end": ok(0.9, ["End cut"]),
      "mergedWith": ok(0.9, ["Merges with the next section"]),
      "start": ok(0.9, ["Start cut"]),
    },
  },
  "src/monotonic-path/PathSegmentIterator.ts": {
    class: ok(0.9, ["Iterator over path segments"]),
    methods: { "next": ok(0.9, ["Iterator protocol method"]) },
  },
  "src/segment/Segment.ts": {
    class: ok(0.95, ["A segment; exact"]),
    methods: {
      "intersection": ok(0.85, ["Computes the intersection with another segment"]),
      "isDegenerated": ok(0.9, ["Predicate for a degenerate segment"]),
      "project": ok(0.8, ["Projects a coordinate onto the segment"]),
      "toPair": ok(0.9, ["Returns the two endpoints"]),
      "toPrimitive": ok(0.9, ["Converts to a plain object"]),
    },
  },
  "src/segment/SegmentFactory.ts": {
    class: ok(0.9, ["Creates segments"]),
    methods: { "create": ok(0.9, ["Creates a segment"]) },
  },
  "src/segment/SegmentIntersection.ts": {
    class: ok(0.85, ["Intersection of two segments"]),
    methods: {
      "#allowedAngle": ok(0.85, ["Allowed angle threshold"]),
      "#arcIntersection": ok(0.9, ["Intersection via arcs"]),
      "#coordinateForCrossing": ok(0.85, ["Coordinate for a crossing"]),
      "#degenerateContact": ok(0.85, ["Contact for degenerate segments"]),
      "#nearEndpointContact": ok(0.85, ["Contact near endpoints"]),
      "#overlapIntersection": ok(0.9, ["Overlapping intersection"]),
      "#pointIntersection": ok(0.9, ["Point intersection"]),
      "#toleranceOverlap": ok(0.85, ["Overlap within tolerance"]),
      "resolve": ok(0.85, [
        "Single-method class; resolve is a good generic verb for producing the intersection",
      ]),
    },
  },
  "src/spheric-geometry/Angle.ts": {
    class: ok(0.9, ["An angle"]),
    methods: {
      "toDegrees": ok(0.9, ["Converts to degrees"]),
      "toRadians": ok(0.9, ["Converts to radians"]),
    },
  },
  "src/spheric-geometry/ArcSpan.ts": {
    class: ok(0.85, ["A span of an arc"]),
    methods: {
      "#pointAt": ok(0.85, ["Point at an angle"]),
      "clip": ok(0.8, ["Clips the span to a range"]),
      "endPoint": ok(0.9, ["End point"]),
      "fromArc": ok(0.85, ["Static factory from an arc"]),
      "opposite": ok(0.85, ["Opposite span"]),
      "startPoint": ok(0.9, ["Start point"]),
      "tangent": ok(0.85, ["Tangent direction"]),
    },
  },
  "src/spheric-geometry/GreatCircleArc.ts": {
    class: ok(0.9, ["An arc on a great circle"]),
    methods: {
      "#angularLength": ok(0.9, ["Angular length"]),
      "#plane": ok(0.9, ["Plane of the great circle"]),
      "angleTo": ok(0.8, ["Angle to another arc"]),
      "contains": ok(0.85, ["Contains a point"]),
      "endpoints": ok(0.9, ["Endpoints"]),
      "fromPositions": ok(0.85, ["Static factory from positions"]),
      "midpoint": ok(0.9, ["Midpoint"]),
      "planeIntersections": ok(0.85, ["Intersections with a plane"]),
      "project": ok(0.8, ["Projects a point onto the arc"]),
    },
  },
  "src/spheric-geometry/GreatCirclePlane.ts": {
    class: ok(0.9, ["A great circle plane"]),
    methods: {
      "angleTo": ok(0.8, ["Angle to another plane"]),
      "intersectionWith": ok(0.9, ["Intersection with another plane"]),
      "isDegenerate": ok(0.9, ["Degenerate predicate"]),
      "unitNormal": ok(0.9, ["Unit normal vector"]),
    },
  },
  "src/spheric-geometry/ToleranceCorridor.ts": {
    class: ok(0.85, ["A corridor with tolerance"]),
    methods: {
      "#angularTravel": ok(0.85, ["Angular travel within tolerance"]),
      "overlap": rename(
        0.7,
        ["redundant with Corridor semantics; a single-method class should use resolve"],
        "resolve",
        ["returns a value; the class name carries the meaning"],
      ),
    },
  },
  "src/spheric-geometry/ToleranceCorridorFactory.ts": {
    class: ok(0.9, ["Creates tolerance corridors"]),
    methods: { "create": ok(0.9, ["Creates a corridor"]) },
  },
  "src/spheric-geometry/UnitVector3.ts": {
    class: ok(0.9, ["A 3D unit vector"]),
    methods: {
      "angularDistance": ok(0.9, ["Angular distance to another unit vector"]),
      "normalized": ok(0.85, ["Static factory returning a normalized vector"]),
      "opposite": ok(0.9, ["Opposite unit vector"]),
    },
  },
  "src/spheric-geometry/Vector3.ts": {
    class: ok(0.9, ["A 3D vector"]),
    methods: {
      "add": ok(0.9, ["Adds two vectors"]),
      "cross": ok(0.9, ["Cross product"]),
      "dot": ok(0.9, ["Dot product"]),
      "magnitude": ok(0.9, ["Vector magnitude"]),
      "toPrimitive": ok(0.9, ["Converts to a plain object"]),
    },
  },
};

const projectRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));

function main(): void {
  const symbols = extractSymbols(projectRoot);
  const byFile = new Map<string, { filePath: string; classSymbol: typeof symbols[number] | undefined; methods: typeof symbols }>();

  for (const symbol of symbols) {
    let entry = byFile.get(symbol.filePath);
    if (entry === undefined) {
      entry = { filePath: symbol.filePath, classSymbol: undefined, methods: [] };
      byFile.set(symbol.filePath, entry);
    }
    if (symbol.kind === "method") entry.methods.push(symbol);
    else entry.classSymbol = symbol;
  }

  for (const entry of byFile.values()) {
    const fileEvaluation = evaluations[entry.filePath];
    if (fileEvaluation === undefined) {
      throw new Error(`Missing evaluation for ${entry.filePath}`);
    }
    if (entry.classSymbol === undefined) {
      throw new Error(`Missing class symbol for ${entry.filePath}`);
    }

    const methods = entry.methods.map((symbol) => {
      const evaluation = fileEvaluation.methods[symbol.name];
      if (evaluation === undefined) {
        throw new Error(`Missing evaluation for ${symbol.id}`);
      }
      return { name: symbol.name, ...evaluation };
    });

    const singlePublicMethod = entry.methods.filter(
      (symbol) => !symbol.name.startsWith("#"),
    ).length === 1;

    const json = {
      source: entry.filePath,
      class: {
        name: entry.classSymbol.name,
        kind: entry.classSymbol.kind,
        singlePublicMethod,
        ...fileEvaluation.class,
      },
      methods,
    };

    const outPath = resolve(
      projectRoot,
      entry.filePath.replace(/^src\//, "score/").replace(/\.ts$/, ".json"),
    );
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(json, null, 2)}\n`);
  }
}

main();
