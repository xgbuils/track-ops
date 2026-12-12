import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { extractClassInfo } from "archunit";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const tsconfigPath = resolve(projectRoot, "tsconfig.json");
const thresholdArg = process.argv.find((argument) =>
  argument.startsWith("--threshold="),
);
const threshold = thresholdArg === undefined
  ? 0.8
  : Number(thresholdArg.slice("--threshold=".length));
const showAll = process.argv.includes("--all");
const showDataClumps = process.argv.includes("--data-clumps");
const skipTests = process.argv.includes("--skip-tests");

function toProjectPath(fileName) {
  return relative(projectRoot, fileName).replaceAll("\\", "/");
}

function memberName(name) {
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return null;
}

function parameterTypeText(parameter, sourceFile, checker) {
  if (parameter.type !== undefined) {
    return parameter.type.getText(sourceFile);
  }
  return checker.typeToString(checker.getTypeAtLocation(parameter)) || "unknown";
}

function callableLabel(node) {
  if (ts.isConstructorDeclaration(node)) {
    const owner = node.parent !== undefined
      && ts.isClassLike(node.parent)
      ? node.parent.name?.text
      : null;
    return `${owner ?? "<anonymous>"}.constructor`;
  }

  const name = node.name === undefined ? null : memberName(node.name);
  if (ts.isMethodDeclaration(node)) {
    const owner = node.parent !== undefined
      && ts.isClassLike(node.parent)
      ? node.parent.name?.text
      : null;
    return `${owner ?? "<anonymous>"}.${name ?? "<anonymous>"}`;
  }
  return name ?? "<anonymous>";
}

function enclosingCallable(sourceFile, node) {
  let current = node.parent;
  while (current !== undefined) {
    if (
      ts.isMethodDeclaration(current)
      || ts.isFunctionDeclaration(current)
      || ts.isFunctionExpression(current)
      || ts.isArrowFunction(current)
    ) {
      const name = current.name === undefined
        ? null
        : memberName(current.name);
      const owner = ts.isMethodDeclaration(current)
        && current.parent !== undefined
        && ts.isClassLike(current.parent)
        ? current.parent.name?.text
        : null;
      return owner !== null && name !== null
        ? `${owner}.${name}`
        : name ?? "<anonymous>";
    }
    current = current.parent;
  }
  return "<top-level>";
}

function buildTypeScriptData() {
  const configFile = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  if (configFile.error !== undefined) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, "\n"));
  }

  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    projectRoot,
  );
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const checker = program.getTypeChecker();
  const symbolToKey = new Map();
  const methodsByKey = new Map();
  const parameterGroups = new Map();

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    const filePath = toProjectPath(sourceFile.fileName);

    function registerMethods(node) {
      if (ts.isClassDeclaration(node) && node.name !== undefined) {
        const className = node.name.text;
        for (const member of node.members) {
          if (!ts.isMethodDeclaration(member) || member.name === undefined) {
            continue;
          }

          const name = memberName(member.name);
          if (name === null) continue;

          const symbol = checker.getSymbolAtLocation(member.name);
          const key = `${filePath}:${className}:${name}`;
          const start = sourceFile.getLineAndCharacterOfPosition(
            member.name.getStart(sourceFile),
          );
          const method = {
            key,
            className,
            name,
            filePath,
            line: start.line + 1,
            isStatic: member.modifiers?.some(
              (modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword,
            ) ?? false,
          };

          methodsByKey.set(key, method);
          if (symbol !== undefined) symbolToKey.set(symbol, key);
        }
      }

      ts.forEachChild(node, registerMethods);
    }
    registerMethods(sourceFile);
  }

  const callSitesByKey = new Map();
  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    function registerCallSites(node) {
      if (!ts.isCallExpression(node)) {
        ts.forEachChild(node, registerCallSites);
        return;
      }

      const expression = node.expression;
      const nameNode = ts.isPropertyAccessExpression(expression)
        ? expression.name
        : ts.isIdentifier(expression)
          ? expression
          : null;
      if (nameNode !== null) {
        const symbol = checker.getSymbolAtLocation(nameNode);
        if (symbol !== undefined) {
          const key = symbolToKey.get(symbol);
          if (key !== undefined) {
            const line = sourceFile.getLineAndCharacterOfPosition(
              node.getStart(sourceFile),
            ).line + 1;
            const sites = callSitesByKey.get(key) ?? [];
            sites.push({
              filePath: toProjectPath(sourceFile.fileName),
              line,
              caller: enclosingCallable(sourceFile, node),
            });
            callSitesByKey.set(key, sites);
          }
        }
      }

      ts.forEachChild(node, registerCallSites);
    }
    registerCallSites(sourceFile);
  }

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    function registerParameterGroup(node) {
      const isCallable = ts.isMethodDeclaration(node)
        || ts.isFunctionDeclaration(node)
        || ts.isConstructorDeclaration(node)
        || ts.isFunctionExpression(node)
        || ts.isArrowFunction(node);
      if (!isCallable || node.parameters.length < 2) {
        ts.forEachChild(node, registerParameterGroup);
        return;
      }

      const key = node.parameters
        .map((parameter) => parameterTypeText(parameter, sourceFile, checker))
        .join(", ");
      const line = sourceFile.getLineAndCharacterOfPosition(
        node.getStart(sourceFile),
      ).line + 1;
      const entry = {
        filePath: toProjectPath(sourceFile.fileName),
        line,
        callable: callableLabel(node),
      };
      const groups = parameterGroups.get(key) ?? [];
      groups.push(entry);
      parameterGroups.set(key, groups);

      ts.forEachChild(node, registerParameterGroup);
    }
    registerParameterGroup(sourceFile);
  }

  return { methodsByKey, callSitesByKey, parameterGroups };
}

function lcom96b(classInfo) {
  const methodCount = classInfo.methods.length;
  const fieldCount = classInfo.fields.length;
  if (methodCount === 0 || fieldCount === 0) return 0;

  const accessCounts = new Map(
    classInfo.fields.map((field) => [field.name, field.accessedBy.length]),
  );
  const missingAccesses = classInfo.fields.reduce(
    (sum, field) => sum + (methodCount - (accessCounts.get(field.name) ?? 0)),
    0,
  );
  return missingAccesses / (fieldCount * methodCount);
}

function cohesionComponents(classInfo) {
  const methodNames = classInfo.methods.map((method) => method.name);
  const fieldsByMethod = new Map(
    classInfo.methods.map((method) => [method.name, method.accessedFields]),
  );
  const adjacency = new Map(
    methodNames.map((method) => [method, new Set()]),
  );

  for (let first = 0; first < methodNames.length; first++) {
    for (let second = first + 1; second < methodNames.length; second++) {
      const firstMethod = methodNames[first];
      const secondMethod = methodNames[second];
      const sharesField = fieldsByMethod.get(firstMethod).some((field) =>
        fieldsByMethod.get(secondMethod).includes(field),
      );
      if (sharesField) {
        adjacency.get(firstMethod).add(secondMethod);
        adjacency.get(secondMethod).add(firstMethod);
      }
    }
  }

  const visited = new Set();
  const components = [];
  for (const method of methodNames) {
    if (visited.has(method)) continue;

    const component = [];
    const stack = [method];
    visited.add(method);
    while (stack.length > 0) {
      const current = stack.pop();
      component.push(current);
      for (const neighbor of adjacency.get(current)) {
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

function renderDataClumps() {
  const classInfos = extractClassInfo();
  const { parameterGroups } = buildTypeScriptData();

  process.stdout.write("Field data clumps (fields accessed by the same methods):\n");
  let fieldClumpCount = 0;
  for (const classInfo of classInfos) {
    const fieldsByAccess = new Map();
    for (const field of classInfo.fields) {
      const accessKey = [...field.accessedBy].sort().join("|");
      if (accessKey === "") continue;
      const fields = fieldsByAccess.get(accessKey) ?? [];
      fields.push(field.name);
      fieldsByAccess.set(accessKey, fields);
    }

    for (const [accessKey, fields] of fieldsByAccess) {
      if (fields.length < 2) continue;
      fieldClumpCount++;
      process.stdout.write(
        `  ${classInfo.name}: ${fields.join(", ")}\n`,
      );
      process.stdout.write(`    accessed together by: ${accessKey}\n`);
    }
  }
  if (fieldClumpCount === 0) {
    process.stdout.write("  <none>\n");
  }

  process.stdout.write("\nParameter data clumps (repeated signatures):\n");
  let parameterClumpCount = 0;
  for (const [key, entries] of [...parameterGroups].sort(
    (first, second) => second[1].length - first[1].length,
  )) {
    const visibleEntries = skipTests
      ? entries.filter((entry) =>
        !entry.filePath.includes("/__tests__/")
        && !entry.filePath.endsWith(".test.ts"),
      )
      : entries;
    if (visibleEntries.length < 2) continue;

    parameterClumpCount++;
    process.stdout.write(`  (${key}) x${visibleEntries.length}\n`);
    for (const entry of visibleEntries) {
      process.stdout.write(
        `    ${entry.filePath}:${entry.line} ${entry.callable}\n`,
      );
    }
  }
  if (parameterClumpCount === 0) {
    process.stdout.write("  <none>\n");
  }
}

function renderReport() {
  if (showDataClumps) {
    renderDataClumps();
    return;
  }

  const classInfos = extractClassInfo();
  const { methodsByKey, callSitesByKey } = buildTypeScriptData();
  const flaggedClasses = classInfos
    .map((classInfo) => ({ classInfo, score: lcom96b(classInfo) }))
    .filter(({ score }) => showAll || score >= threshold)
    .sort((first, second) => second.score - first.score);

  if (flaggedClasses.length === 0) {
    process.stdout.write(
      `All classes are below LCOM96b threshold ${threshold}.\n`,
    );
    return;
  }

  for (const { classInfo, score } of flaggedClasses) {
    process.stdout.write(
      `\n${classInfo.name} (${classInfo.filePath})\n`,
    );
    process.stdout.write(`  LCOM96b = ${score.toFixed(3)}\n`);

    process.stdout.write("  Method-field components:\n");
    for (const component of cohesionComponents(classInfo)) {
      const fields = classInfo.fields
        .filter((field) =>
          field.accessedBy.some((method) => component.includes(method)),
        )
        .map((field) => field.name);
      const methods = component.join(", ");
      process.stdout.write(`    - methods: ${methods}\n`);
      process.stdout.write(`      fields: ${fields.join(", ") || "<none>"}\n`);
    }

    process.stdout.write("  Methods and call sites:\n");
    for (const method of classInfo.methods) {
      const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
      const declaration = methodsByKey.get(key);
      const sites = callSitesByKey.get(key) ?? [];
      const declarationText = declaration === undefined
        ? `${classInfo.filePath}`
        : `${declaration.filePath}:${declaration.line}`;
      process.stdout.write(
        `    - ${method.name} (${declarationText})`,
      );
      if (sites.length === 0) {
        process.stdout.write(" [no call sites found]\n");
        continue;
      }
      process.stdout.write("\n");
      for (const site of sites) {
        process.stdout.write(
          `        ${site.filePath}:${site.line} in ${site.caller}\n`,
        );
      }
    }
  }
}

renderReport();
