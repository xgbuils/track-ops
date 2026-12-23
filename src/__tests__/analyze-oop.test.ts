import { describe, expect, it } from "vitest";

// @ts-expect-error the analyzer script ships no type declarations
const analyzer = await import("../../scripts/analyze-oop.mjs");
const { hasTrampData, unpackingByType } = analyzer;

describe("hasTrampData", () => {
  const classInfo = { filePath: "src/Tool.ts", name: "Tool" };

  it("detects the same collaborator passed to two methods by one caller", () => {
    const methodsForType = new Map([
      ["run", { parameter: "target", members: ["work"], index: 0 }],
      ["reset", { parameter: "target", members: ["reset"], index: 0 }],
    ]);
    const callSitesByKey = new Map([
      [
        "src/Tool.ts:Tool:run",
        [{
          filePath: "src/Coordinator.ts",
          line: 1,
          caller: "Coordinator.orchestrate",
          argumentTexts: ["this.#target"],
        }],
      ],
      [
        "src/Tool.ts:Tool:reset",
        [{
          filePath: "src/Coordinator.ts",
          line: 2,
          caller: "Coordinator.orchestrate",
          argumentTexts: ["this.#target"],
        }],
      ],
    ]);

    expect(hasTrampData(methodsForType, callSitesByKey, classInfo)).toBe(true);
  });

  it("ignores internal forwarding within the same class", () => {
    const methodsForType = new Map([
      ["isBorder", { parameter: "coord", members: ["toPrimitive"], index: 0 }],
      ["inner", { parameter: "coord", members: ["toPrimitive"], index: 0 }],
    ]);
    const callSitesByKey = new Map([
      [
        "src/Tool.ts:Tool:isBorder",
        [{
          filePath: "src/Tool.ts",
          line: 1,
          caller: "Tool.includes",
          argumentTexts: ["coord"],
        }],
      ],
      [
        "src/Tool.ts:Tool:inner",
        [{
          filePath: "src/Tool.ts",
          line: 2,
          caller: "Tool.includes",
          argumentTexts: ["coord"],
        }],
      ],
    ]);

    expect(hasTrampData(methodsForType, callSitesByKey, classInfo)).toBe(false);
  });

  it("rejects distinct per-call values", () => {
    const methodsForType = new Map([
      ["a", { parameter: "point", members: ["toPrimitive"], index: 0 }],
      ["b", { parameter: "point", members: ["toPrimitive"], index: 0 }],
    ]);
    const callSitesByKey = new Map([
      [
        "src/Tool.ts:Tool:a",
        [{
          filePath: "src/Caller.ts",
          line: 1,
          caller: "Caller.go",
          argumentTexts: ["first"],
        }],
      ],
      [
        "src/Tool.ts:Tool:b",
        [{
          filePath: "src/Caller.ts",
          line: 2,
          caller: "Caller.go",
          argumentTexts: ["second"],
        }],
      ],
    ]);

    expect(hasTrampData(methodsForType, callSitesByKey, classInfo)).toBe(false);
  });
});

describe("unpackingByType", () => {
  it("groups methods that unpack the same foreign type", () => {
    const receiver = (member: string) => [{
      parameter: "point",
      type: "Point",
      member,
      index: 0,
    }];
    const methods = [
      {
        method: { name: "inside" },
        isStatic: false,
        analysis: { parameterReceivers: receiver("toPrimitive") },
      },
      {
        method: { name: "contains" },
        isStatic: false,
        analysis: { parameterReceivers: receiver("toPrimitive") },
      },
    ];

    const unpackers = unpackingByType(methods, { name: "Box" });

    expect([...unpackers.keys()]).toEqual(["Point"]);
    expect([...unpackers.get("Point")!.keys()]).toEqual(["inside", "contains"]);
  });
});
