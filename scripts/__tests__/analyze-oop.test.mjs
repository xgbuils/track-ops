import { describe, expect, it } from "vitest";
import {
  cohesionComponents,
  detectProblems,
  detectStructuralProblems,
  lcom96b,
} from "../analyze-oop.mjs";

function analysis({
  branches = 0,
  privateCallees = [],
  publicCallees = [],
  ownFields = [],
  foreignAccesses = 0,
  accessorConsumptions = [],
  parameterCount = 0,
  returnsFieldLiteral = false,
  whileLoops = 0,
  advanceCalls = 0,
  ownFieldWrites = [],
  throwStatements = [],
  containsCalls = [],
  isGenerator = false,
} = {}) {
  return {
    branches,
    privateCallees,
    publicCallees,
    ownFields,
    ownFieldReads: [],
    foreignAccesses,
    argumentTuples: [],
    parameterReceivers: [],
    constructedTypes: [],
    accessorConsumptions,
    parameterCount,
    returnsFieldLiteral,
    whileLoops,
    advanceCalls,
    ownFieldWrites,
    throwStatements,
    containsCalls,
    isGenerator,
  };
}

function buildFixture({ name, filePath, methods, fields }) {
  const classInfo = {
    name,
    filePath,
    methods: methods.map((method) => ({ name: method.name })),
    fields: fields.map((field) => ({ name: field.name })),
  };
  const methodsByKey = new Map();
  const methodAnalysisByKey = new Map();
  for (const method of methods) {
    const key = `${filePath}:${name}:${method.name}`;
    methodsByKey.set(key, { isStatic: method.isStatic ?? false, line: 1 });
    methodAnalysisByKey.set(key, analysis(method.analysis));
  }
  return { classInfo, methodsByKey, methodAnalysisByKey };
}

function cohesion(fixture) {
  return cohesionComponents(
    fixture.classInfo,
    fixture.methodsByKey,
    new Set(),
    fixture.methodAnalysisByKey,
  );
}

function structuralProblems(fixture) {
  return detectStructuralProblems(
    fixture.classInfo,
    fixture.methodsByKey,
    fixture.methodAnalysisByKey,
    { outgoing: new Map(), incoming: new Map() },
    new Set(),
  );
}

function detectedProblems(fixture) {
  return detectProblems(
    fixture.classInfo,
    fixture.methodsByKey,
    fixture.methodAnalysisByKey,
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    new Map(),
  );
}

describe("analyze-oop cohesion", () => {
  it("keeps a thin public facade connected to its private helpers", () => {
    const fixture = buildFixture({
      name: "CleanFacade",
      filePath: "src/__fixtures__/CleanFacade.ts",
      methods: [
        {
          name: "execute",
          analysis: {
            branches: 2,
            privateCallees: ["#stepA", "#stepB", "#stepC"],
            ownFields: [],
          },
        },
        { name: "#stepA", analysis: { ownFields: ["#x"] } },
        { name: "#stepB", analysis: { ownFields: ["#x", "#y"] } },
        { name: "#stepC", analysis: { ownFields: ["#y"] } },
      ],
      fields: [{ name: "#x" }, { name: "#y" }],
    });

    expect(cohesion(fixture)).toHaveLength(1);
    expect(lcom96b(
      fixture.classInfo,
      fixture.methodsByKey,
      new Set(),
      fixture.methodAnalysisByKey,
    )).toBe(0.25);
    expect(
      structuralProblems(fixture).some(
        (problem) => problem.type === "fragmented_cohesion",
      ),
    ).toBe(false);
    expect(
      detectedProblems(fixture).some(
        (problem) => problem.type === "orchestrator",
      ),
    ).toBe(false);
  });

  it("still flags genuinely disconnected methods as fragmented cohesion", () => {
    const fixture = buildFixture({
      name: "Fragmented",
      filePath: "src/__fixtures__/Fragmented.ts",
      methods: [
        { name: "first", analysis: { ownFields: ["#x"] } },
        { name: "#second", analysis: { ownFields: ["#y"] } },
      ],
      fields: [{ name: "#x" }, { name: "#y" }],
    });

    expect(cohesion(fixture)).toHaveLength(2);
    expect(
      structuralProblems(fixture).some(
        (problem) => problem.type === "fragmented_cohesion",
      ),
    ).toBe(true);
  });

  it("recommends using a single-field collaborator directly instead of a delegating method", () => {
    const filePath = "src/area/Area.ts";
    const className = "Area";
    const methodsByKey = new Map();
    const methodAnalysisByKey = new Map();

    for (const method of ["clipSegment", "includes"]) {
      const key = `${filePath}:${className}:${method}`;
      methodsByKey.set(key, { isStatic: false, line: 1 });
      methodAnalysisByKey.set(
        key,
        analysis({
          ownFields: [method === "clipSegment" ? "#clipper" : "#north"],
        }),
      );
    }

    const classInfo = {
      name: className,
      filePath,
      methods: [{ name: "clipSegment" }, { name: "includes" }],
      fields: [
        { name: "#clipper", accessedBy: ["clipSegment"] },
        { name: "#north", accessedBy: ["includes"] },
      ],
    };

    const problems = detectStructuralProblems(
      classInfo,
      methodsByKey,
      methodAnalysisByKey,
      { outgoing: new Map(), incoming: new Map() },
      new Set(),
    );
    const fragmented = problems.find(
      (problem) => problem.type === "fragmented_cohesion",
    );

    expect(fragmented).toBeDefined();
    expect(
      fragmented.guidance.some((hint) =>
        hint.includes("let its callers use #clipper directly")
      ),
    ).toBe(true);
  });

  it("keeps flagging heavy orchestrators while ignoring thin facades", () => {
    const fixture = buildFixture({
      name: "HeavyOrchestrator",
      filePath: "src/__fixtures__/HeavyOrchestrator.ts",
      methods: [
        {
          name: "execute",
          analysis: {
            branches: 5,
            privateCallees: ["#stepA", "#stepB", "#stepC", "#stepD"],
            ownFields: [],
          },
        },
        { name: "#stepA", analysis: { ownFields: ["#x"] } },
        { name: "#stepB", analysis: { ownFields: ["#y"] } },
        { name: "#stepC", analysis: { ownFields: ["#x"] } },
        { name: "#stepD", analysis: { ownFields: ["#y"] } },
      ],
      fields: [{ name: "#x" }, { name: "#y" }],
    });

    const orchestrator = detectedProblems(fixture).find(
      (problem) => problem.type === "orchestrator",
    );
    expect(orchestrator).toBeDefined();
    expect(orchestrator.method).toBe("execute");
  });
});

describe("analyze-oop refactoring smells", () => {
  it("flags loop-driven stepping", () => {
    const fixture = buildFixture({
      name: "TwoPathScanner",
      filePath: "src/__fixtures__/TwoPathScanner.ts",
      methods: [
        {
          name: "resolve",
          analysis: { whileLoops: 1, advanceCalls: 2 },
        },
      ],
      fields: [],
    });

    const problem = detectedProblems(fixture).find(
      (candidate) => candidate.type === "loop_stepping",
    );
    expect(problem).toBeDefined();
    expect(problem.method).toBe("resolve");
  });

  it("flags iteration state stored on the instance", () => {
    const fixture = buildFixture({
      name: "CursorIterable",
      filePath: "src/__fixtures__/CursorIterable.ts",
      methods: [
        {
          name: "[Symbol.iterator]",
          analysis: {
            isGenerator: true,
            ownFieldWrites: [{ field: "current", line: 12 }],
          },
        },
      ],
      fields: [{ name: "#current" }],
    });

    const problem = detectedProblems(fixture).find(
      (candidate) => candidate.type === "shared_iteration_state",
    );
    expect(problem).toBeDefined();
    expect(problem.evidence[0]).toContain("#current");
  });

  it("flags possible redundant containment guards", () => {
    const fixture = buildFixture({
      name: "OverlapFinder",
      filePath: "src/__fixtures__/OverlapFinder.ts",
      methods: [
        {
          name: "resolve",
          analysis: {
            throwStatements: [{ line: 8, text: "new RangeError()" }],
            containsCalls: [{ line: 6, text: "this.#area.contains(candidate)" }],
          },
        },
      ],
      fields: [{ name: "#area" }],
    });

    const problem = detectedProblems(fixture).find(
      (candidate) => candidate.type === "redundant_guard",
    );
    expect(problem).toBeDefined();
    expect(problem.method).toBe("resolve");
  });

  it("flags method names that repeat the class responsibility", () => {
    const fixture = buildFixture({
      name: "Area",
      filePath: "src/__fixtures__/Area.ts",
      methods: [
        {
          name: "computeArea",
          analysis: {},
        },
      ],
      fields: [],
    });

    const problem = detectedProblems(fixture).find(
      (candidate) => candidate.type === "redundant_method_name",
    );
    expect(problem).toBeDefined();
    expect(problem.method).toBe("computeArea");
  });
});

describe("analyze-oop accessor indirection", () => {
  it("flags methods that read own state through a public accessor", () => {
    const fixture = buildFixture({
      name: "AccessorIndirection",
      filePath: "src/__fixtures__/AccessorIndirection.ts",
      methods: [
        {
          name: "toPrimitive",
          analysis: {
            ownFields: ["#x", "#y", "#z"],
            parameterCount: 0,
            branches: 0,
            returnsFieldLiteral: true,
          },
        },
        {
          name: "dot",
          analysis: {
            ownFields: [],
            publicCallees: ["toPrimitive"],
            accessorConsumptions: ["toPrimitive"],
            parameterCount: 1,
          },
        },
      ],
      fields: [{ name: "#x" }, { name: "#y" }, { name: "#z" }],
    });

    const problem = detectedProblems(fixture).find(
      (candidate) => candidate.type === "accessor_indirection",
    );
    expect(problem).toBeDefined();
    expect(problem.method).toBe("dot");
    expect(
      detectedProblems(fixture).some(
        (candidate) => candidate.type === "misplaced_behavior",
      ),
    ).toBe(false);
  });

  it("still flags genuine misplaced behavior", () => {
    const fixture = buildFixture({
      name: "Misplaced",
      filePath: "src/__fixtures__/Misplaced.ts",
      methods: [
        {
          name: "compute",
          analysis: {
            ownFields: [],
            foreignAccesses: 2,
            parameterCount: 1,
          },
        },
      ],
      fields: [{ name: "#value" }],
    });

    const misplaced = detectedProblems(fixture).find(
      (candidate) => candidate.type === "misplaced_behavior",
    );
    expect(misplaced).toBeDefined();
    expect(misplaced.method).toBe("compute");
    expect(
      detectedProblems(fixture).some(
        (candidate) => candidate.type === "accessor_indirection",
      ),
    ).toBe(false);
  });

  it("does not flag own methods that are not pure accessors", () => {
    const fixture = buildFixture({
      name: "OwnComputation",
      filePath: "src/__fixtures__/OwnComputation.ts",
      methods: [
        {
          name: "magnitude",
          analysis: {
            ownFields: ["#x"],
            parameterCount: 0,
            branches: 0,
            returnsFieldLiteral: false,
          },
        },
        {
          name: "compute",
          analysis: {
            ownFields: [],
            publicCallees: ["magnitude"],
            accessorConsumptions: ["magnitude"],
            parameterCount: 0,
          },
        },
      ],
      fields: [{ name: "#x" }],
    });

    const problems = detectedProblems(fixture);
    expect(
      problems.some((problem) => problem.type === "accessor_indirection"),
    ).toBe(false);
    expect(
      problems.some((problem) => problem.type === "misplaced_behavior"),
    ).toBe(false);
  });
});
