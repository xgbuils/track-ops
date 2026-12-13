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
  ownFields = [],
  foreignAccesses = 0,
} = {}) {
  return {
    branches,
    privateCallees,
    ownFields,
    ownFieldReads: [],
    foreignAccesses,
    argumentTuples: [],
    parameterReceivers: [],
    constructedTypes: [],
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
