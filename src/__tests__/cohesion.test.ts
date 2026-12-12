import { describe, expect, it } from "vitest";
import { extractClassInfo, metrics } from "archunit";

function methodFieldComponents(
  classInfo: ReturnType<typeof extractClassInfo>[number],
): Array<Array<string>> {
  const methods = classInfo.methods.map((method) => method.name);
  const fieldsByMethod = new Map(
    classInfo.methods.map((method) => [method.name, method.accessedFields]),
  );
  const adjacency = new Map(methods.map((method) => [method, new Set<string>()]));

  for (let first = 0; first < methods.length; first++) {
    for (let second = first + 1; second < methods.length; second++) {
      const firstMethod = methods[first];
      const secondMethod = methods[second];
      const sharesField = fieldsByMethod.get(firstMethod)!.some((field) =>
        fieldsByMethod.get(secondMethod)!.includes(field),
      );
      if (sharesField) {
        adjacency.get(firstMethod)!.add(secondMethod);
        adjacency.get(secondMethod)!.add(firstMethod);
      }
    }
  }

  const visited = new Set<string>();
  const components: Array<Array<string>> = [];
  for (const method of methods) {
    if (visited.has(method)) continue;

    const component: string[] = [];
    const stack = [method];
    visited.add(method);
    while (stack.length > 0) {
      const current = stack.pop()!;
      component.push(current);
      for (const neighbor of adjacency.get(current)!) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          stack.push(neighbor);
        }
      }
    }
    components.push(component);
  }

  return components;
}

describe("code cohesion", () => {
  it("keeps class LCOM96b below 0.8", async () => {
    const violations = await metrics()
      .lcom()
      .lcom96b()
      .shouldBeBelow(0.8)
      .check();

    const classInfos = extractClassInfo();
    const details = violations.map((violation) => {
      const metricViolation = violation as {
        className: string;
        filePath: string;
      };
      const classInfo = classInfos.find(
        (candidate) =>
          candidate.name === metricViolation.className
          && candidate.filePath === metricViolation.filePath,
      );
      if (classInfo === undefined) return violation.toString();

      const components = methodFieldComponents(classInfo)
        .map((component) => `[${component.join(", ")}]`)
        .join(", ");
      return `${violation.toString()}\n  method groups: ${components}`;
    });

    expect(
      violations.map((violation) => violation.toString()),
      details.join("\n\n"),
    ).toEqual([]);
  });
});
