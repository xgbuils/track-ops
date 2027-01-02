import { readFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

async function loadExtractClassInfo() {
  const module = await import("archunit");
  const extractClassInfo = module.extractClassInfo
    ?? module.default?.extractClassInfo;
  if (typeof extractClassInfo !== "function") {
    throw new Error(
      "The installed 'archunit' package does not export 'extractClassInfo'. "
      + "It may expose a different API (for example 'extractGraph').",
    );
  }
  return extractClassInfo;
}

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const tsconfigPath = resolve(projectRoot, "tsconfig.json");
const thresholdArg = process.argv.find((argument) =>
  argument.startsWith("--threshold="),
);
const threshold = thresholdArg === undefined
  ? 0.35
  : Number(thresholdArg.slice("--threshold=".length));
const showAll = process.argv.includes("--all");
const showDataClumps = process.argv.includes("--data-clumps");
const skipTests = process.argv.includes("--skip-tests");
const showWorstPrompt = process.argv.includes("--worst")
  && process.argv.includes("--prompt");
const showHelp = process.argv.includes("--help") || process.argv.includes("-h");
const DETECTOR_THRESHOLDS = {
  branches: 4,
  privateCallees: 3,
};
const SEVERITY_WEIGHTS = {
  orchestrator: 3,
  missing_abstraction: 2,
  tramp_collaborator: 3,
  misplaced_behavior: 2,
  construction_data: 2,
  accessor_indirection: 2,
  primitive_unpacking: 2,
  loop_stepping: 2,
  shared_iteration_state: 3,
  redundant_guard: 1,
  redundant_method_name: 1,
  duplicated_logic: 2,
};
const PROBLEM_PRIORITY = {
  tramp_collaborator: 0,
  misplaced_behavior: 1,
  accessor_indirection: 1,
  primitive_unpacking: 2,
  orchestrator: 2,
  construction_data: 3,
  shared_iteration_state: 0,
  loop_stepping: 2,
  redundant_guard: 3,
  redundant_method_name: 3,
  duplicated_logic: 2,
};
const GLOBAL_OBJECTS = new Set([
  "Array",
  "Math",
  "Number",
  "Object",
  "String",
  "JSON",
  "console",
  "process",
]);
const PRIMITIVE_FIELD_TYPES = new Set(["number", "string", "boolean"]);
const UNPACKING_MEMBERS = new Set(["toPrimitive", "toPair"]);

function isReferenceLike(text) {
  return /^[A-Za-z_$]/.test(text);
}

function isConstructionTarget(className, typeName) {
  return typeName !== null
    && typeName !== undefined
    && /^[A-Z]/.test(typeName)
    && !GLOBAL_OBJECTS.has(typeName)
    && typeName !== className;
}

function toProjectPath(fileName) {
  return relative(projectRoot, fileName).replaceAll("\\", "/");
}

function duplicationFilePath(name) {
  const normalized = name.replaceAll("\\", "/");
  if (normalized.startsWith("src/")) return normalized;
  if (resolve(normalized) === normalized) return toProjectPath(normalized);
  return `src/${normalized}`;
}

async function loadDuplicationByFile() {
  const reportPath = resolve(projectRoot, "report", "jscpd-report.json");
  let report;
  try {
    report = JSON.parse(await readFile(reportPath, "utf8"));
  } catch {
    return new Map();
  }

  const byFile = new Map();
  for (const duplicate of report.duplicates ?? []) {
    const tokens = Number(duplicate.tokens) || 0;
    for (const file of [duplicate.firstFile, duplicate.secondFile]) {
      if (file === undefined || file.name === undefined) continue;
      const filePath = duplicationFilePath(file.name);
      byFile.set(filePath, (byFile.get(filePath) ?? 0) + tokens);
    }
  }
  return byFile;
}

function memberName(name) {
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  if (
    ts.isComputedPropertyName(name)
    && ts.isPropertyAccessExpression(name.expression)
    && ts.isIdentifier(name.expression.expression)
    && name.expression.expression.text === "Symbol"
    && name.expression.name.text === "iterator"
  ) {
    return "[Symbol.iterator]";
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

function isFunctionLike(node) {
  return ts.isMethodDeclaration(node)
    || ts.isConstructorDeclaration(node)
    || ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node);
}

function isAssignmentTarget(node) {
  const parent = node.parent;
  if (parent === undefined) return false;

  if (ts.isBinaryExpression(parent) && parent.left === node) {
    return [
      ts.SyntaxKind.EqualsToken,
      ts.SyntaxKind.PlusEqualsToken,
      ts.SyntaxKind.MinusEqualsToken,
      ts.SyntaxKind.AsteriskEqualsToken,
      ts.SyntaxKind.SlashEqualsToken,
      ts.SyntaxKind.PercentEqualsToken,
      ts.SyntaxKind.AsteriskAsteriskEqualsToken,
      ts.SyntaxKind.AmpersandEqualsToken,
      ts.SyntaxKind.BarEqualsToken,
      ts.SyntaxKind.CaretEqualsToken,
      ts.SyntaxKind.LessThanLessThanEqualsToken,
      ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
      ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
      ts.SyntaxKind.AmpersandAmpersandEqualsToken,
      ts.SyntaxKind.BarBarEqualsToken,
      ts.SyntaxKind.QuestionQuestionEqualsToken,
    ].includes(parent.operatorToken.kind);
  }

  if (
    (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent))
    && parent.operand === node
  ) {
    return parent.operator === ts.SyntaxKind.PlusPlusToken
      || parent.operator === ts.SyntaxKind.MinusMinusToken;
  }

  return false;
}

function newExpressionTypeName(node, checker) {
  if (ts.isIdentifier(node.expression)) {
    return node.expression.text;
  }
  return checker.getSymbolAtLocation(node.expression)?.getName() ?? null;
}

function importIsTypeOnly(node) {
  if (node.importClause?.isTypeOnly === true) return true;
  const namedBindings = node.importClause?.namedBindings;
  if (namedBindings !== undefined && ts.isNamedImports(namedBindings)) {
    return namedBindings.elements.length > 0
      && namedBindings.elements.every((element) => element.isTypeOnly === true);
  }
  return false;
}

function analyzeMethodBody(method, sourceFile, checker, privateFields = new Set()) {
  const analysis = {
    branches: 0,
    privateCallees: new Set(),
    publicCallees: new Set(),
    ownFields: new Set(),
    ownFieldReads: [],
    foreignAccesses: 0,
    argumentTuples: [],
    parameterReceivers: [],
    constructedTypes: new Set(),
    whileLoops: 0,
    advanceCalls: 0,
    ownFieldWrites: [],
    throwStatements: [],
    containsCalls: [],
    isGenerator: method.asteriskToken !== undefined,
  };
  const accessorBindings = new Map();
  const accessorConsumptions = new Set();
  let returnCount = 0;
  let fieldLiteralReturnCount = 0;

  const parameters = new Map(
    method.parameters
      .map((parameter, index) => {
        const name = parameter.name === undefined
          ? null
          : memberName(parameter.name);
        if (name === null) return null;
        return [
          name,
          {
            name,
            type: parameterTypeText(parameter, sourceFile, checker),
            index,
          },
        ];
      })
      .filter((entry) => entry !== null),
  );

  function ownCallCallee(expression) {
    if (
      !ts.isCallExpression(expression)
      || !ts.isPropertyAccessExpression(expression.expression)
      || expression.expression.expression.kind !== ts.SyntaxKind.ThisKeyword
    ) {
      return null;
    }
    return memberName(expression.expression.name);
  }

  function isOwnFieldAccess(expression) {
    return (
      ts.isPropertyAccessExpression(expression)
      && expression.expression.kind === ts.SyntaxKind.ThisKeyword
      && ts.isPrivateIdentifier(expression.name)
    );
  }

  function isOwnFieldLiteral(expression) {
    if (!ts.isObjectLiteralExpression(expression)) return false;
    const properties = expression.properties;
    if (properties.length === 0) return false;
    return properties.every((property) =>
      ts.isPropertyAssignment(property) && isOwnFieldAccess(property.initializer),
    );
  }

  function walk(node, newArgumentType = null, shadowedParameters = new Set()) {
    if (isFunctionLike(node) && node !== method) {
      const nestedParameters = node.parameters
        .map((parameter) =>
          parameter.name === undefined ? null : memberName(parameter.name),
        )
        .filter((name) => name !== null);
      const nestedShadowed = new Set([...shadowedParameters, ...nestedParameters]);
      ts.forEachChild(node, (child) => walk(child, newArgumentType, nestedShadowed));
      return;
    }

    if (ts.isReturnStatement(node)) {
      returnCount++;
      if (node.expression !== undefined && isOwnFieldLiteral(node.expression)) {
        fieldLiteralReturnCount++;
      }
    }

    if (ts.isThrowStatement(node)) {
      analysis.throwStatements.push({
        line: sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        ).line + 1,
        text: node.expression?.getText(sourceFile) ?? "",
      });
    }

    if (ts.isVariableDeclaration(node) && node.initializer !== undefined) {
      const callee = ownCallCallee(node.initializer);
      if (callee !== null && ts.isIdentifier(node.name)) {
        accessorBindings.set(node.name.text, callee);
      }
    }

    if (
      ts.isIfStatement(node)
      || ts.isConditionalExpression(node)
      || ts.isSwitchStatement(node)
    ) {
      analysis.branches++;
    }
    if (
      ts.isBinaryExpression(node)
      && (
        node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
        || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
        || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
      )
    ) {
      analysis.branches++;
    }

    if (ts.isWhileStatement(node)) {
      analysis.whileLoops++;
    }

    if (ts.isPropertyAccessExpression(node)) {
      const isCallee = node.parent !== undefined
        && ts.isCallExpression(node.parent)
        && node.parent.expression === node;
      const accessedMember = memberName(node.name);
      if (
        node.expression.kind === ts.SyntaxKind.ThisKeyword
        && ts.isPrivateIdentifier(node.name)
        && (!isCallee || privateFields.has(node.name.text))
      ) {
        analysis.ownFields.add(node.name.text);
        if (!isAssignmentTarget(node)) {
          analysis.ownFieldReads.push({
            field: node.name.text,
            newArgumentType,
            line: sourceFile.getLineAndCharacterOfPosition(
              node.name.getStart(sourceFile),
            ).line + 1,
          });
        } else {
          analysis.ownFieldWrites.push({
            field: node.name.text,
            line: sourceFile.getLineAndCharacterOfPosition(
              node.name.getStart(sourceFile),
            ).line + 1,
          });
        }
      } else if (
        !(
          ts.isIdentifier(node.expression)
          && GLOBAL_OBJECTS.has(node.expression.text)
        )
      ) {
        analysis.foreignAccesses++;
      }

      if (ts.isIdentifier(node.expression)) {
        const parameter = parameters.get(node.expression.text);
        if (
          parameter !== undefined
          && accessedMember !== null
          && !shadowedParameters.has(node.expression.text)
        ) {
          analysis.parameterReceivers.push({
            parameter: parameter.name,
            type: parameter.type,
            member: accessedMember,
            index: parameter.index,
          });
        }
      }

      if (
        !isCallee
        && ts.isIdentifier(node.expression)
        && accessorBindings.has(node.expression.text)
      ) {
        accessorConsumptions.add(accessorBindings.get(node.expression.text));
      }
    }

    if (
      ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
    ) {
      if (ts.isPrivateIdentifier(node.expression.name)) {
        const callee = node.expression.name.text;
        if (!privateFields.has(callee)) {
          analysis.privateCallees.add(callee);
          if (node.arguments.length >= 2) {
            const argumentsText = node.arguments
              .map((argument) => argument.getText(sourceFile))
              .join("|");
            analysis.argumentTuples.push({ callee, argumentsText });
          }
        }
      } else if (
        node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
        && ts.isIdentifier(node.expression.name)
      ) {
        analysis.publicCallees.add(node.expression.name.text);
      }

      const calleeName = memberName(node.expression.name);
      if (calleeName === "advance" || calleeName === "next") {
        analysis.advanceCalls++;
      }
      if (calleeName === "contains" || calleeName === "includes") {
        analysis.containsCalls.push({
          line: sourceFile.getLineAndCharacterOfPosition(
            node.getStart(sourceFile),
          ).line + 1,
          text: node.expression.getText(sourceFile),
        });
      }
    }

    if (ts.isNewExpression(node)) {
      const constructedType = newExpressionTypeName(node, checker);
      if (constructedType !== null) {
        analysis.constructedTypes.add(constructedType);
      }
      walk(node.expression, newArgumentType, shadowedParameters);
      for (const typeArgument of node.typeArguments ?? []) {
        walk(typeArgument, newArgumentType, shadowedParameters);
      }
      for (const argument of node.arguments ?? []) {
        walk(argument, constructedType, shadowedParameters);
      }
      return;
    }

    ts.forEachChild(node, (child) => walk(child, newArgumentType, shadowedParameters));
  }

  walk(method.body ?? method);

  return {
    branches: analysis.branches,
    privateCallees: [...analysis.privateCallees],
    publicCallees: [...analysis.publicCallees],
    ownFields: [...analysis.ownFields],
    ownFieldReads: analysis.ownFieldReads,
    foreignAccesses: analysis.foreignAccesses,
    argumentTuples: analysis.argumentTuples,
    parameterReceivers: analysis.parameterReceivers,
    constructedTypes: [...analysis.constructedTypes],
    accessorConsumptions: [...accessorConsumptions],
    parameterCount: method.parameters.length,
    returnsFieldLiteral: returnCount > 0 && fieldLiteralReturnCount === returnCount,
    whileLoops: analysis.whileLoops,
    advanceCalls: analysis.advanceCalls,
    ownFieldWrites: analysis.ownFieldWrites,
    throwStatements: analysis.throwStatements,
    containsCalls: analysis.containsCalls,
    isGenerator: analysis.isGenerator,
  };
}

function enclosingCallable(sourceFile, node) {
  let current = node.parent;
  while (current !== undefined) {
    if (
      ts.isMethodDeclaration(current)
      || ts.isConstructorDeclaration(current)
      || ts.isFunctionDeclaration(current)
      || ts.isFunctionExpression(current)
      || ts.isArrowFunction(current)
    ) {
      if (ts.isConstructorDeclaration(current)) {
        const owner = current.parent !== undefined
          && ts.isClassLike(current.parent)
          ? current.parent.name?.text
          : null;
        return `${owner ?? "<anonymous>"}.constructor`;
      }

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

export function buildTypeScriptData() {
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
  const declarationToKey = new Map();
  const methodsByKey = new Map();
  const parameterGroups = new Map();
  const classLocationsByKey = new Map();
  const dependenciesByFile = new Map();
  const methodAnalysisByKey = new Map();
  const fieldTypesByClass = new Map();
  const constructorAssignmentsByClass = new Map();
  const newCallSitesByType = new Map();
  const interfaceMembersByFile = new Map();
  const classMembersByKey = new Map();

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    const filePath = toProjectPath(sourceFile.fileName);

    function registerMethods(node) {
      if (ts.isClassDeclaration(node) && node.name !== undefined) {
        const className = node.name.text;
        const classKey = `${filePath}:${className}`;
        const classStart = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        const classEnd = sourceFile.getLineAndCharacterOfPosition(
          node.getEnd(),
        );
        classLocationsByKey.set(classKey, {
          className,
          filePath,
          startLine: classStart.line + 1,
          endLine: classEnd.line + 1,
        });
        const members = new Set();
        for (const member of node.members) {
          if (
            !ts.isPropertyDeclaration(member)
            && !ts.isMethodDeclaration(member)
          ) {
            continue;
          }
          if (member.name === undefined) continue;
          const name = memberName(member.name);
          if (name !== null) members.add(name.replace(/^#/, ""));
        }
        classMembersByKey.set(classKey, members);

        const privateFields = new Set();
        for (const member of node.members) {
          if (
            !ts.isPropertyDeclaration(member)
            || member.name === undefined
            || !ts.isPrivateIdentifier(member.name)
          ) {
            continue;
          }
          privateFields.add(member.name.text);
        }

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
          methodAnalysisByKey.set(
            key,
            analyzeMethodBody(member, sourceFile, checker, privateFields),
          );
          if (symbol !== undefined) {
            const declaration = symbol.valueDeclaration
              ?? symbol.declarations?.[0];
            if (declaration !== undefined) {
              declarationToKey.set(declaration, key);
            }
          }
        }

        const fieldTypes = new Map();
        for (const member of node.members) {
          if (!ts.isPropertyDeclaration(member) || member.name === undefined) {
            continue;
          }
          const fieldName = memberName(member.name);
          if (fieldName === null) continue;
          fieldTypes.set(
            fieldName,
            member.type !== undefined
              ? member.type.getText(sourceFile)
              : checker.typeToString(
                  checker.getTypeAtLocation(member.name),
                ) || "unknown",
          );
        }
        fieldTypesByClass.set(classKey, fieldTypes);

        const constructorAssignments = [];
        for (const member of node.members) {
          if (!ts.isConstructorDeclaration(member)) continue;

          const collectConstructorAssignments = (bodyNode) => {
            if (isFunctionLike(bodyNode) && bodyNode !== member) return;

            if (
              ts.isBinaryExpression(bodyNode)
              && bodyNode.operatorToken.kind === ts.SyntaxKind.EqualsToken
            ) {
              const left = bodyNode.left;
              const right = bodyNode.right;
              if (
                ts.isPropertyAccessExpression(left)
                && left.expression.kind === ts.SyntaxKind.ThisKeyword
                && ts.isPrivateIdentifier(left.name)
              ) {
                const fieldName = left.name.text;
                let calleeName = null;
                if (
                  ts.isCallExpression(right)
                  && ts.isPropertyAccessExpression(right.expression)
                  && right.expression.expression.kind
                    === ts.SyntaxKind.ThisKeyword
                  && ts.isPrivateIdentifier(right.expression.name)
                ) {
                  calleeName = right.expression.name.text;
                }
                if (calleeName !== null) {
                  const line = sourceFile.getLineAndCharacterOfPosition(
                    bodyNode.getStart(sourceFile),
                  ).line + 1;
                  constructorAssignments.push({
                    fieldName,
                    calleeName,
                    line,
                  });
                }
              }
            }

            ts.forEachChild(bodyNode, collectConstructorAssignments);
          };
          collectConstructorAssignments(member.body ?? member);
        }
        constructorAssignmentsByClass.set(classKey, constructorAssignments);
      }

      ts.forEachChild(node, registerMethods);
    }
    registerMethods(sourceFile);
  }

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    const filePath = toProjectPath(sourceFile.fileName);
    const collectInterfaces = (node) => {
      if (ts.isInterfaceDeclaration(node) && node.name !== undefined) {
        const members = [];
        for (const member of node.members) {
          if (member.name === undefined) continue;
          const name = memberName(member.name);
          if (name !== null) members.push(name);
        }
        const list = interfaceMembersByFile.get(filePath) ?? [];
        list.push({ name: node.name.text, members });
        interfaceMembersByFile.set(filePath, list);
      }
      ts.forEachChild(node, collectInterfaces);
    };
    collectInterfaces(sourceFile);
  }

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!sourceFile.fileName.includes("/src/")) continue;

    const filePath = toProjectPath(sourceFile.fileName);
    const imports = [];

    function registerImports(node) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        imports.push({
          specifier: node.moduleSpecifier.text,
          isTypeOnly: importIsTypeOnly(node),
        });
      }
      ts.forEachChild(node, registerImports);
    }
    registerImports(sourceFile);
    dependenciesByFile.set(filePath, imports);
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
          const declaration = symbol.valueDeclaration
            ?? symbol.declarations?.[0];
          const key = declaration === undefined
            ? undefined
            : declarationToKey.get(declaration);
          if (key !== undefined) {
            const line = sourceFile.getLineAndCharacterOfPosition(
              node.getStart(sourceFile),
            ).line + 1;
            const sites = callSitesByKey.get(key) ?? [];
            sites.push({
              filePath: toProjectPath(sourceFile.fileName),
              line,
              caller: enclosingCallable(sourceFile, node),
              argumentTexts: (node.arguments ?? []).map((argument) =>
                argument.getText(sourceFile),
              ),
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

    function registerNewCallSites(node) {
      if (ts.isNewExpression(node)) {
        const typeName = newExpressionTypeName(node, checker);
        if (typeName !== null) {
          const line = sourceFile.getLineAndCharacterOfPosition(
            node.getStart(sourceFile),
          ).line + 1;
          const sites = newCallSitesByType.get(typeName) ?? [];
          sites.push({
            filePath: toProjectPath(sourceFile.fileName),
            line,
            caller: enclosingCallable(sourceFile, node),
            argumentsText: (node.arguments ?? []).map((argument) =>
              argument.getText(sourceFile),
            ),
          });
          newCallSitesByType.set(typeName, sites);
        }
      }
      ts.forEachChild(node, registerNewCallSites);
    }
    registerNewCallSites(sourceFile);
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

  return {
    methodsByKey,
    callSitesByKey,
    parameterGroups,
    classLocationsByKey,
    dependenciesByFile,
    methodAnalysisByKey,
    fieldTypesByClass,
    constructorAssignmentsByClass,
    newCallSitesByType,
    interfaceMembersByFile,
    classMembersByKey,
  };
}

function instanceMethodNames(classInfo, methodsByKey) {
  return classInfo.methods
    .filter((method) =>
      !methodsByKey.get(
        `${classInfo.filePath}:${classInfo.name}:${method.name}`,
      )?.isStatic,
    )
    .map((method) => method.name);
}

function passThroughFields(classInfo, methodsByKey, methodAnalysisByKey) {
  const readsByField = new Map();
  const forwarders = [];

  for (const methodName of instanceMethodNames(classInfo, methodsByKey)) {
    const key = `${classInfo.filePath}:${classInfo.name}:${methodName}`;
    const analysis = methodAnalysisByKey.get(key);
    for (const read of analysis?.ownFieldReads ?? []) {
      const entry = readsByField.get(read.field)
        ?? { total: 0, ownConstructor: 0 };
      entry.total += 1;
      if (read.newArgumentType === classInfo.name) entry.ownConstructor += 1;
      readsByField.set(read.field, entry);
      forwarders.push({
        field: read.field,
        method: methodName,
        line: read.line,
      });
    }
  }

  const fields = new Set(
    [...readsByField.entries()]
      .filter(([, entry]) =>
        entry.total > 0 && entry.ownConstructor === entry.total,
      )
      .map(([field]) => field),
  );

  return { fields, forwarders };
}

export function effectiveFieldsByMethod(
  classInfo,
  methodsByKey,
  methodAnalysisByKey,
) {
  const methodNames = new Set(instanceMethodNames(classInfo, methodsByKey));
  const analysisByName = new Map();
  for (const method of classInfo.methods) {
    const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
    const analysis = methodAnalysisByKey.get(key);
    if (analysis !== undefined) analysisByName.set(method.name, analysis);
  }

  const resolve = (methodName, seen) => {
    const analysis = analysisByName.get(methodName);
    const fields = new Set(analysis?.ownFields ?? []);
    const ownCallees = [
      ...(analysis?.privateCallees ?? []),
      ...(analysis?.publicCallees ?? []),
    ];
    for (const callee of ownCallees) {
      if (!methodNames.has(callee) || seen.has(callee)) continue;
      seen.add(callee);
      for (const field of resolve(callee, seen)) fields.add(field);
      seen.delete(callee);
    }
    return fields;
  };

  const fieldsByMethod = new Map();
  for (const methodName of methodNames) {
    fieldsByMethod.set(methodName, resolve(methodName, new Set([methodName])));
  }
  return fieldsByMethod;
}

export function accessorMethodNames(
  classInfo,
  methodsByKey,
  methodAnalysisByKey,
) {
  const accessors = new Set();
  for (const method of classInfo.methods) {
    if (method.name.startsWith("#")) continue;
    const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
    const analysis = methodAnalysisByKey.get(key);
    const isStatic = methodsByKey.get(key)?.isStatic ?? false;
    if (
      analysis !== undefined
      && !isStatic
      && analysis.parameterCount === 0
      && analysis.branches === 0
      && analysis.returnsFieldLiteral
      && analysis.ownFields.length > 0
    ) {
      accessors.add(method.name);
    }
  }
  return accessors;
}

export function lcom96b(
  classInfo,
  methodsByKey,
  excludedFields = new Set(),
  methodAnalysisByKey = new Map(),
) {
  const instanceMethods = new Set(instanceMethodNames(classInfo, methodsByKey));
  const methodCount = instanceMethods.size;
  const fields = classInfo.fields.filter((field) =>
    !excludedFields.has(field.name),
  );
  const fieldCount = fields.length;
  if (methodCount === 0 || fieldCount === 0) return 0;

  const fieldsByMethod = effectiveFieldsByMethod(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );
  const accessCounts = new Map(
    fields.map((field) => [
      field.name,
      [...fieldsByMethod.values()].filter((accessed) =>
        accessed.has(field.name),
      ).length,
    ]),
  );
  const missingAccesses = fields.reduce(
    (sum, field) => sum + (methodCount - (accessCounts.get(field.name) ?? 0)),
    0,
  );
  return missingAccesses / (fieldCount * methodCount);
}

function normalizeExpressionText(text) {
  return text
    .replace(/^this\.#/, "")
    .replace(/^this\./, "")
    .replace(/^#/, "")
    .trim();
}

export function projectedLcomAfterRemoval(
  classInfo,
  methodsByKey,
  removedMethodNames,
  removedFieldNames,
  excludedFields = new Set(),
  methodAnalysisByKey = new Map(),
) {
  const instanceMethods = new Set(instanceMethodNames(classInfo, methodsByKey));
  for (const name of removedMethodNames) instanceMethods.delete(name);
  const methodCount = instanceMethods.size;
  const fields = classInfo.fields.filter((field) =>
    !excludedFields.has(field.name) && !removedFieldNames.has(field.name),
  );
  const fieldCount = fields.length;
  if (methodCount === 0 || fieldCount === 0) return 0;

  const fieldsByMethod = effectiveFieldsByMethod(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );
  const accessCounts = new Map(
    fields.map((field) => [
      field.name,
      [...fieldsByMethod.entries()].filter(([method, accessed]) =>
        instanceMethods.has(method) && accessed.has(field.name),
      ).length,
    ]),
  );
  const missingAccesses = fields.reduce(
    (sum, field) => sum + (methodCount - (accessCounts.get(field.name) ?? 0)),
    0,
  );
  return missingAccesses / (fieldCount * methodCount);
}

export function cohesionComponents(
  classInfo,
  methodsByKey,
  excludedFields = new Set(),
  methodAnalysisByKey = new Map(),
) {
  const methodNames = instanceMethodNames(classInfo, methodsByKey);
  const effectiveFields = effectiveFieldsByMethod(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );
  const fieldsByMethod = new Map(
    methodNames.map((method) => [
      method,
      [...(effectiveFields.get(method) ?? new Set())]
        .filter((field) => !excludedFields.has(field)),
    ]),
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

async function renderDataClumps() {
  const extractClassInfo = await loadExtractClassInfo();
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

function isTestFile(filePath) {
  return filePath.includes("/__tests__/") || filePath.endsWith(".test.ts");
}

function fieldClumps(classInfo, excludedFields = new Set()) {
  const fieldsByAccess = new Map();
  for (const field of classInfo.fields) {
    if (excludedFields.has(field.name)) continue;
    const accessKey = [...field.accessedBy].sort().join("|");
    if (accessKey === "") continue;
    const fields = fieldsByAccess.get(accessKey) ?? [];
    fields.push(field.name);
    fieldsByAccess.set(accessKey, fields);
  }

  return [...fieldsByAccess.entries()]
    .filter(([, fields]) => fields.length >= 2)
    .map(([accessKey, fields]) => ({ fields, accessedBy: accessKey.split("|") }));
}

function incomingDependencies(classInfo, dependenciesByFile) {
  const incoming = [];
  const targetPath = resolve(projectRoot, classInfo.filePath);
  for (const [filePath, imports] of dependenciesByFile) {
    if (filePath === classInfo.filePath) continue;
    if (isTestFile(filePath)) continue;

    const importingDirectory = resolve(projectRoot, dirname(filePath));
    const directImport = imports.some((specifier) => {
      if (specifier.isTypeOnly || !specifier.specifier.startsWith(".")) {
        return false;
      }
      const resolved = resolve(importingDirectory, specifier.specifier);
      return resolved === targetPath
        || `${resolved}.ts` === targetPath
        || resolved.replace(/\.ts$/, "") === targetPath.replace(/\.ts$/, "");
    });
    if (directImport && filePath !== classInfo.filePath) {
      incoming.push(filePath);
    }
  }
  return incoming;
}

function resolveInternalSpecifier(filePath, specifier) {
  if (!specifier.startsWith(".")) return null;
  const resolved = resolve(projectRoot, dirname(filePath), specifier);
  const relativePath = relative(projectRoot, resolved).replaceAll("\\", "/");
  if (relativePath.startsWith("..") || relativePath === "") return null;
  return relativePath.endsWith(".ts") ? relativePath : `${relativePath}.ts`;
}

function buildFileDependencyGraph(dependenciesByFile) {
  const outgoing = new Map();
  const incoming = new Map();

  for (const [filePath, imports] of dependenciesByFile) {
    if (isTestFile(filePath)) continue;
    const targets = new Set();
    for (const entry of imports) {
      if (entry.isTypeOnly) continue;
      const specifier = entry.specifier;
      const target = resolveInternalSpecifier(filePath, specifier);
      if (target === null) continue;
      targets.add(target);

      const dependents = incoming.get(target) ?? new Set();
      dependents.add(filePath);
      incoming.set(target, dependents);
    }
    outgoing.set(filePath, targets);
  }

  return { outgoing, incoming };
}

function cyclicFiles(graph) {
  const indexByFile = new Map();
  const lowlinkByFile = new Map();
  const stack = [];
  const onStack = new Set();
  const cyclic = new Set();
  let nextIndex = 0;

  function strongConnect(file) {
    indexByFile.set(file, nextIndex);
    lowlinkByFile.set(file, nextIndex);
    nextIndex += 1;
    stack.push(file);
    onStack.add(file);

    for (const target of graph.outgoing.get(file) ?? []) {
      if (!indexByFile.has(target)) {
        strongConnect(target);
        lowlinkByFile.set(
          file,
          Math.min(lowlinkByFile.get(file), lowlinkByFile.get(target)),
        );
      } else if (onStack.has(target)) {
        lowlinkByFile.set(
          file,
          Math.min(lowlinkByFile.get(file), indexByFile.get(target)),
        );
      }
    }

    if (lowlinkByFile.get(file) === indexByFile.get(file)) {
      const component = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        component.push(member);
      } while (member !== file);

      if (component.length > 1) {
        for (const member of component) cyclic.add(member);
      }
    }
  }

  for (const file of graph.outgoing.keys()) {
    if (!indexByFile.has(file)) strongConnect(file);
  }

  return cyclic;
}

function findCyclePath(graph, start) {
  const visited = new Set();
  const path = [];

  function visit(file) {
    if (visited.has(file)) return null;
    visited.add(file);
    path.push(file);

    for (const target of graph.outgoing.get(file) ?? []) {
      if (target === start) {
        return [...path, start];
      }
      const found = visit(target);
      if (found !== null) return found;
    }

    path.pop();
    return null;
  }

  return visit(start);
}

function normalize(values) {
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  if (maximum === minimum) return values.map(() => 0);
  return values.map((value) => (value - minimum) / (maximum - minimum));
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

export function detectStructuralProblems(
  classInfo,
  methodsByKey,
  methodAnalysisByKey,
  graph,
  cyclic,
) {
  const problems = [];
  const filePath = classInfo.filePath;
  const ce = graph.outgoing.get(filePath)?.size ?? 0;
  const ca = graph.incoming.get(filePath)?.size ?? 0;
  const instability = ce + ca === 0 ? 0 : ce / (ce + ca);

  if (cyclic.has(filePath)) {
    const cyclePath = findCyclePath(graph, filePath) ?? [filePath];
    problems.push({
      type: "cyclic_dependency",
      severity: 3,
      title: "Cyclic dependency",
      method: "",
      methods: [],
      line: null,
      evidence: [
        `value-import cycle: ${cyclePath.join(" -> ")}`,
      ],
      guidance: [
        "break the cycle by extracting a shared interface or moving shared behavior into a leaf collaborator",
        "depend on abstractions rather than concrete classes across the cycle boundary",
      ],
    });
  }

  if (ce >= 3 || ca >= 3) {
    problems.push({
      type: "high_coupling",
      severity: 2,
      title: "High coupling",
      method: "",
      methods: [],
      line: null,
      evidence: [
        `${ce} outgoing dependencies`,
        `${ca} incoming dependencies`,
        `instability I = ${instability.toFixed(2)} (1 is maximally unstable)`,
      ],
      guidance: [
        "reduce outgoing dependencies by moving behavior closer to the data it uses",
        "reduce incoming dependencies by extracting the depended-on responsibility into its own collaborator",
      ],
    });
  }

  let branches = 0;
  for (const method of classInfo.methods) {
    const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
    branches += methodAnalysisByKey.get(key)?.branches ?? 0;
  }
  const size = classInfo.methods.length + classInfo.fields.length;
  if (size >= 12 || branches >= 6) {
    problems.push({
      type: "high_complexity",
      severity: 2,
      title: "High complexity",
      method: "",
      methods: [],
      line: null,
      evidence: [
        `${size} methods and fields`,
        `${branches} decision branches`,
      ],
      guidance: [
        "split the class into smaller collaborators grouped by responsibility",
        "extract branch-heavy methods into a strategy or pipeline",
      ],
    });
  }

  const excludedFields = passThroughFields(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  ).fields;
  const components = cohesionComponents(
    classInfo,
    methodsByKey,
    excludedFields,
    methodAnalysisByKey,
  );
  if (components.length >= 2) {
    const singletonGuidance = components
      .filter((component) => component.length === 1)
      .map(([method]) => {
        const accessedFields = classInfo.fields
          .filter((field) => field.accessedBy?.includes(method))
          .map((field) => field.name);
        if (accessedFields.length === 0) {
          return `inline ${method} into its callers or turn it into a local helper`;
        }
        if (accessedFields.length === 1) {
          return `remove ${method} and let its callers use ${accessedFields[0]} directly instead of keeping a delegating method`;
        }
        return null;
      })
      .filter((hint) => hint !== null);

    problems.push({
      type: "fragmented_cohesion",
      severity: 2,
      title: "Fragmented cohesion",
      method: components.flat().join(", "),
      methods: components.flat(),
      line: null,
      evidence: [
        `${components.length} disconnected method/field groups`,
        ...components.map((component) =>
          `group: ${component.join(", ")}`,
        ),
      ],
      guidance: [
        ...singletonGuidance,
        "extract the smaller disconnected group(s) into a dedicated collaborator",
        "keep together only the methods that operate on the same fields",
      ],
    });
  }

  return problems;
}

export function rankClasses(
  classInfos,
  callSitesByKey,
  methodsByKey,
  methodAnalysisByKey,
  parameterGroups,
  fieldTypesByClass,
  constructorAssignmentsByClass,
  newCallSitesByType,
  dependenciesByFile,
  interfaceMembersByFile,
  classMembersByKey,
  duplicationByFile = new Map(),
) {
  const graph = buildFileDependencyGraph(dependenciesByFile);
  const cyclic = cyclicFiles(graph);

  const entries = classInfos.map((classInfo) => {
    const excludedFields = passThroughFields(
      classInfo,
      methodsByKey,
      methodAnalysisByKey,
    ).fields;
    const problems = detectProblems(
      classInfo,
      methodsByKey,
      methodAnalysisByKey,
      parameterGroups,
      callSitesByKey,
      fieldTypesByClass,
      constructorAssignmentsByClass,
      newCallSitesByType,
      interfaceMembersByFile,
      classMembersByKey,
    );
    const structuralProblems = detectStructuralProblems(
      classInfo,
      methodsByKey,
      methodAnalysisByKey,
      graph,
      cyclic,
    );
    const allProblems = [...problems, ...structuralProblems];
    const duplicatedTokens = duplicationByFile.get(classInfo.filePath) ?? 0;
    if (duplicatedTokens > 0) {
      allProblems.push({
        type: "duplicated_logic",
        severity: SEVERITY_WEIGHTS.duplicated_logic,
        title: "Duplicated logic",
        method: "",
        methods: [],
        line: null,
        evidence: [
          `${duplicatedTokens} duplicated tokens in ${classInfo.filePath}`,
        ],
        guidance: [
          "review the duplicated ranges reported by jscpd",
          "extract the shared logic into a dedicated collaborator",
        ],
      });
    }
    allProblems.sort(
      (first, second) =>
        second.severity - first.severity
        || (PROBLEM_PRIORITY[first.type] ?? 3)
          - (PROBLEM_PRIORITY[second.type] ?? 3)
        || second.evidence.length - first.evidence.length
        || first.title.localeCompare(second.title),
    );

    let branches = 0;
    for (const method of classInfo.methods) {
      const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
      branches += methodAnalysisByKey.get(key)?.branches ?? 0;
    }

    const filePath = classInfo.filePath;
    const ce = graph.outgoing.get(filePath)?.size ?? 0;
    const ca = graph.incoming.get(filePath)?.size ?? 0;
    const instability = ce + ca === 0 ? 0 : ce / (ce + ca);

    return {
      classInfo,
      problems: allProblems,
      excludedFields,
      raw: {
        cohesion: lcom96b(
          classInfo,
          methodsByKey,
          excludedFields,
          methodAnalysisByKey,
        ),
        branches,
        size:
          classInfo.methods.length
          + classInfo.fields.length
          - excludedFields.size,
        ce,
        ca,
        instability,
        inCycle: cyclic.has(filePath),
        smellSeverity: allProblems.reduce(
          (sum, problem) => sum + problem.severity,
          0,
        ),
        technicalCollaborators: allProblems.filter(
          (problem) => problem.type === "technical_collaborator",
        ).length,
        duplicatedTokens,
      },
    };
  });

  const branchesNorm = normalize(entries.map((entry) => entry.raw.branches));
  const sizeNorm = normalize(entries.map((entry) => entry.raw.size));
  const couplingLoadNorm = normalize(
    entries.map((entry) => Math.max(entry.raw.ce, entry.raw.ca)),
  );
  const smellsNorm = normalize(
    entries.map((entry) => entry.raw.smellSeverity),
  );
  const adaptationNorm = normalize(
    entries.map((entry) => entry.raw.technicalCollaborators),
  );

  const ranked = entries.map((entry, index) => {
    const cohesion = entry.raw.cohesion;
    const coupling = clamp01(
      0.7 * couplingLoadNorm[index] + 0.3 * (entry.raw.inCycle ? 1 : 0),
    );
    const complexity = 0.5 * branchesNorm[index] + 0.5 * sizeNorm[index];
    const smells = smellsNorm[index];
    const adaptation = adaptationNorm[index];
    const overall =
      0.30 * cohesion
      + 0.25 * coupling
      + 0.20 * complexity
      + 0.15 * smells
      + 0.10 * adaptation;

    return {
      ...entry,
      subScores: { cohesion, coupling, complexity, smells, adaptation },
      overall,
    };
  });

  ranked.sort((first, second) =>
    second.overall - first.overall
    || second.raw.cohesion - first.raw.cohesion
    || second.raw.ce - first.raw.ce
    || second.raw.ca - first.raw.ca
    || first.classInfo.filePath.localeCompare(second.classInfo.filePath),
  );

  return ranked;
}

function detectTechnicalCollaboratorProblem(
  classInfo,
  fieldTypesByClass,
  interfaceMembersByFile,
  classMembersByKey,
  newCallSitesByType,
) {
  const className = classInfo.name;
  if (className.endsWith("Factory") || isTestFile(classInfo.filePath)) {
    return null;
  }

  const constructionSites = (newCallSitesByType.get(className) ?? [])
    .filter((site) => !isTestFile(site.filePath));
  if (constructionSites.length !== 1) return null;

  const site = constructionSites[0];
  const producer = site.caller.includes(".")
    ? site.caller.slice(0, site.caller.lastIndexOf("."))
    : site.caller;
  if (producer === "" || producer === className) return null;

  const producerMembers = classMembersByKey.get(
    `${site.filePath}:${producer}`,
  );
  if (producerMembers === undefined) return null;

  const classKey = `${classInfo.filePath}:${className}`;
  const fieldTypes = fieldTypesByClass.get(classKey) ?? new Map();
  const localInterfaces = interfaceMembersByFile.get(classInfo.filePath) ?? [];

  for (const interfaceInfo of localInterfaces) {
    const referencedByFields = [...fieldTypes.entries()]
      .filter(([, type]) => type === interfaceInfo.name)
      .map(([field]) => field);
    if (referencedByFields.length === 0) continue;

    const mirrored = interfaceInfo.members.filter((member) =>
      producerMembers.has(member),
    );
    if (mirrored.length !== interfaceInfo.members.length) continue;

    return {
      type: "technical_collaborator",
      severity: 3,
      title: "Technical collaborator (adapter over private state)",
      label: "Class",
      method: className,
      methods: [],
      line: site.line,
      evidence: [
        `${className} is only constructed by ${producer} (${site.filePath}:${site.line})`,
        `${interfaceInfo.name} mirrors ${producer}: ${interfaceInfo.members.join(", ")}`,
        `${className} stores ${referencedByFields.join(", ")} typed as ${interfaceInfo.name}`,
      ],
      guidance: [
        `move the behavior back onto ${producer}, or onto the domain object the methods already receive`,
        "do not introduce an adapter/mirror type to cross another class's private fields",
        "prefer 'move behavior to the data it uses' over extracting an orchestrator",
      ],
    };
  }

  return null;
}

export function hasTrampData(methodsForType, callSitesByKey, classInfo) {
  const externalArguments = new Map();

  for (const [methodName, info] of methodsForType) {
    const key = `${classInfo.filePath}:${classInfo.name}:${methodName}`;
    for (const site of callSitesByKey.get(key) ?? []) {
      if (isTestFile(site.filePath)) continue;
      if (site.caller.startsWith(`${classInfo.name}.`)) continue;
      if (site.caller === "<top-level>") continue;

      const argument = (site.argumentTexts ?? [])[info.index];
      if (argument === undefined) continue;
      const text = argument.trim();
      if (!isReferenceLike(text)) continue;

      const byCaller = externalArguments.get(site.caller) ?? new Map();
      const byMethod = byCaller.get(methodName) ?? new Set();
      byMethod.add(text);
      byCaller.set(methodName, byMethod);
      externalArguments.set(site.caller, byCaller);
    }
  }

  for (const byCaller of externalArguments.values()) {
    const methodsByText = new Map();
    for (const [methodName, texts] of byCaller) {
      for (const text of texts) {
        const methods = methodsByText.get(text) ?? new Set();
        methods.add(methodName);
        methodsByText.set(text, methods);
      }
    }
    for (const methods of methodsByText.values()) {
      if (methods.size >= 2) return true;
    }
  }

  return false;
}

export function unpackingByType(methods, classInfo) {
  const unpackers = new Map();

  for (const { method, analysis, isStatic } of methods) {
    if (isStatic) continue;
    for (const receiver of analysis.parameterReceivers) {
      if (!/^[A-Z]/.test(receiver.type)) continue;
      if (receiver.type === classInfo.name) continue;
      if (!UNPACKING_MEMBERS.has(receiver.member)) continue;

      const byMethod = unpackers.get(receiver.type) ?? new Map();
      const members = byMethod.get(method.name) ?? new Set();
      members.add(receiver.member);
      byMethod.set(method.name, members);
      unpackers.set(receiver.type, byMethod);
    }
  }

  return unpackers;
}

export function detectProblems(
  classInfo,
  methodsByKey,
  methodAnalysisByKey,
  parameterGroups,
  callSitesByKey,
  fieldTypesByClass,
  constructorAssignmentsByClass,
  newCallSitesByType,
  interfaceMembersByFile,
  classMembersByKey,
) {
  const problems = [];
  const methods = classInfo.methods
    .map((method) => ({
      method,
      key: `${classInfo.filePath}:${classInfo.name}:${method.name}`,
      analysis: methodAnalysisByKey.get(
        `${classInfo.filePath}:${classInfo.name}:${method.name}`,
      ),
    }))
    .filter((entry) => entry.analysis !== undefined)
    .map((entry) => ({
      ...entry,
      isStatic: methodsByKey.get(entry.key)?.isStatic ?? false,
      line: methodsByKey.get(entry.key)?.line,
    }));

  const readersByField = new Map();
  for (const entry of methods) {
    for (const read of entry.analysis.ownFieldReads) {
      const readers = readersByField.get(read.field) ?? new Set();
      readers.add(entry.method.name);
      readersByField.set(read.field, readers);
    }
  }

  const passThrough = passThroughFields(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );

  const effectiveFields = effectiveFieldsByMethod(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );

  for (const { method, analysis, isStatic, line } of methods) {
    const isPrivate = method.name.startsWith("#");
    if (
      !isStatic
      && !isPrivate
      && analysis.branches >= DETECTOR_THRESHOLDS.branches
      && analysis.privateCallees.length >= DETECTOR_THRESHOLDS.privateCallees
    ) {
      problems.push({
        type: "orchestrator",
        severity: SEVERITY_WEIGHTS.orchestrator,
        title: "Orchestrator method",
        method: method.name,
        methods: [method.name],
        line,
        evidence: [
          `${analysis.branches} decision branches`,
          `${analysis.privateCallees.length} private methods called`,
          `private_callees: ${analysis.privateCallees.join(", ")}`,
        ],
        guidance: [
          "extract the orchestrated steps into a dedicated collaborator",
          "consider a pipeline/strategy so coordination stops mixing with detail",
          "check whether each private step belongs to this class or to a collaborator",
        ],
      });
    }

    if (
      !isStatic
      && (effectiveFields.get(method.name)?.size ?? 0) === 0
      && analysis.foreignAccesses >= 1
    ) {
      problems.push({
        type: "misplaced_behavior",
        severity: SEVERITY_WEIGHTS.misplaced_behavior,
        title: "Misplaced behavior",
        method: method.name,
        methods: [method.name],
        line,
        evidence: [
          "does not access any instance field directly or through own methods",
          ...(analysis.privateCallees.length > 0
            ? [`${analysis.privateCallees.length} private delegations`]
            : []),
          `${analysis.foreignAccesses} foreign member accesses`,
        ],
        guidance: [
          "decide in order: 1) if a parameter duplicates an existing field, drop the parameter and read the field instead; 2) else, if a parameter is object state that should survive between calls, promote it to a private field (if it is re-created or reset on every call, it is method state, so keep it as a parameter); 3) else, extract a class that owns the operation",
          "for move 3: make the parameter the method actually acts on (its receiver) the class state, and make the remaining inputs method arguments",
          "apply exactly one of these three moves, in order; do not introduce a different refactoring.",
        ],
      });
    }
  }

  const accessors = accessorMethodNames(
    classInfo,
    methodsByKey,
    methodAnalysisByKey,
  );
  const accessorConsumers = new Map();
  for (const { method, analysis, isStatic } of methods) {
    if (isStatic || analysis.ownFields.length > 0) continue;
    for (const accessor of analysis.accessorConsumptions ?? []) {
      if (!accessors.has(accessor)) continue;
      const consumers = accessorConsumers.get(accessor) ?? [];
      consumers.push(method.name);
      accessorConsumers.set(accessor, consumers);
    }
  }
  for (const [accessor, consumers] of accessorConsumers) {
    const uniqueConsumers = [...new Set(consumers)];
    problems.push({
      type: "accessor_indirection",
      severity: SEVERITY_WEIGHTS.accessor_indirection,
      title: "Accessor indirection (read fields directly)",
      method: uniqueConsumers.join(", "),
      methods: uniqueConsumers,
      line: null,
      evidence: [
        `${uniqueConsumers.join(", ")} read own state through the ${accessor} accessor`,
      ],
      guidance: [
        "read the private fields directly instead of round-tripping own state through a public accessor",
        "keep the accessor for external callers, but stop using it inside this class",
      ],
    });
  }

  const foreignReceiversByType = new Map();
  for (const { method, analysis, isStatic } of methods) {
    if (isStatic) continue;

    const membersByType = new Map();
    for (const receiver of analysis.parameterReceivers) {
      if (!/^[A-Z]/.test(receiver.type)) continue;
      if (receiver.type === classInfo.name) continue;
      const byParameter = membersByType.get(receiver.type) ?? new Map();
      const info = byParameter.get(receiver.parameter)
        ?? { members: new Set(), index: receiver.index };
      info.members.add(receiver.member);
      byParameter.set(receiver.parameter, info);
      membersByType.set(receiver.type, byParameter);
    }

    for (const [type, byParameter] of membersByType) {
      for (const [parameter, info] of byParameter) {
        const methodsForType = foreignReceiversByType.get(type) ?? new Map();
        methodsForType.set(method.name, {
          parameter,
          members: [...info.members].sort(),
          index: info.index,
        });
        foreignReceiversByType.set(type, methodsForType);
      }
    }
  }

  for (const [type, methodsForType] of foreignReceiversByType) {
    if (methodsForType.size < 2) continue;
    if (!hasTrampData(methodsForType, callSitesByKey, classInfo)) continue;

    problems.push({
      type: "tramp_collaborator",
      severity: SEVERITY_WEIGHTS.tramp_collaborator,
      title: "Tramp collaborator (inject via constructor)",
      method: [...methodsForType.keys()].join(", "),
      methods: [...methodsForType.keys()],
      line: null,
      evidence: [
        `${type} is passed to ${methodsForType.size} methods and used as a member receiver`,
        ...[...methodsForType].map(([methodName, info]) =>
          `${methodName}: uses ${info.parameter}.${info.members.join(", ")}`,
        ),
      ],
      guidance: [
        "inject the collaborator once via the constructor",
        "or move the methods that use it onto the collaborator (feature envy)",
        "check whether it should be grouped with other repeated parameters",
      ],
    });
  }

  for (const [type, unpackers] of unpackingByType(methods, classInfo)) {
    if (unpackers.size < 2) continue;

    problems.push({
      type: "primitive_unpacking",
      severity: SEVERITY_WEIGHTS.primitive_unpacking,
      title: "Repeated primitive unpacking (move onto the value)",
      method: [...unpackers.keys()].join(", "),
      methods: [...unpackers.keys()],
      line: null,
      evidence: [
        `${type} is unpacked into primitives in ${unpackers.size} methods`,
        ...[...unpackers].map(([methodName, members]) =>
          `${methodName}: calls ${[...members].join(", ")}`,
        ),
      ],
      guidance: [
        "move the computation that follows the unpacking onto the value's type",
        "or introduce a value object that encapsulates the unpacked parts",
        "do not inject a per-call value via the constructor",
      ],
    });
  }

  const constructionSources = new Map();
  if (
    !classInfo.name.endsWith("Factory")
    && !classInfo.name.endsWith("Builder")
  ) {
    const constructionReadsByField = new Map();
    for (const entry of methods) {
      for (const read of entry.analysis.ownFieldReads) {
        const reads = constructionReadsByField.get(read.field) ?? [];
        reads.push({
          method: entry.method.name,
          type: read.newArgumentType,
          line: read.line,
        });
        constructionReadsByField.set(read.field, reads);
      }
    }

    const classKey = `${classInfo.filePath}:${classInfo.name}`;
    const fieldTypes = fieldTypesByClass.get(classKey) ?? new Map();
    for (const [field, reads] of constructionReadsByField) {
      if (
        reads.length === 0
        || !PRIMITIVE_FIELD_TYPES.has(fieldTypes.get(field) ?? "")
        || !reads.every((read) =>
          isConstructionTarget(classInfo.name, read.type)
        )
      ) {
        continue;
      }

      const types = new Set(
        reads
          .map((read) => read.type)
          .filter((typeName) =>
            isConstructionTarget(classInfo.name, typeName)
          ),
      );
      for (const typeName of types) {
        const sources = constructionSources.get(typeName) ?? {
          fields: [],
        };
        sources.fields.push({
          field,
          methods: reads.map((read) => read.method),
          line: reads[0].line,
        });
        constructionSources.set(typeName, sources);
      }
    }
  }

  for (const [typeName, sources] of constructionSources) {
    const fields = [...new Set(sources.fields.map((field) => field.field))];
    problems.push({
      type: "construction_data",
      severity: SEVERITY_WEIGHTS.construction_data,
      title: "Construction-only data (inject a factory)",
      label: "Field",
      method: fields.join(", "),
      methods: [
        ...new Set(sources.fields.flatMap((field) => field.methods)),
      ],
      line: sources.fields[0]?.line ?? null,
      evidence: [
        `${typeName} is the only consumer of this data`,
        ...sources.fields.map((field) =>
          `${field.field} is only read to construct ${typeName}`
        ),
      ],
      guidance: [
        `inject a ${typeName} factory that receives ${fields.join(", ")} via its constructor and exposes create(context)`,
        "keep stable configuration in the factory constructor and per-call context in create(...)",
        "if the value varies per call, it is context, not configuration — leave it where it is",
      ],
    });
  }

  const missingEvidence = new Set();
  const missingMethods = new Set();

  for (const [key, entries] of parameterGroups) {
    const classEntries = entries.filter((entry) =>
      entry.filePath === classInfo.filePath
      && entry.callable.startsWith(`${classInfo.name}.`),
    );
    if (classEntries.length < 2) continue;

    missingEvidence.add(
      `repeated signature (${key}) in ${classEntries.map((entry) => entry.callable).join(", ")}`,
    );
    for (const entry of classEntries) {
      missingMethods.add(
        entry.callable.includes(".")
          ? entry.callable.slice(entry.callable.lastIndexOf(".") + 1)
          : entry.callable,
      );
    }
  }

  const tuplesByArguments = new Map();
  for (const { method, analysis } of methods) {
    for (const tuple of analysis.argumentTuples) {
      const entries = tuplesByArguments.get(tuple.argumentsText) ?? [];
      entries.push({ caller: method.name, callee: tuple.callee });
      tuplesByArguments.set(tuple.argumentsText, entries);
    }
  }
  for (const [argumentsText, entries] of tuplesByArguments) {
    const callees = new Set(entries.map((entry) => entry.callee));
    if (callees.size < 2) continue;

    missingEvidence.add(
      `repeated arguments (${argumentsText}) in ${entries.map((entry) => entry.caller).join(", ")}`,
    );
  }

  if (missingEvidence.size > 0) {
    problems.push({
      type: "missing_abstraction",
      severity: SEVERITY_WEIGHTS.missing_abstraction,
      title: "Missing abstraction",
      method: [...missingMethods].join(", "),
      methods: [...missingMethods],
      line: null,
      evidence: [...missingEvidence],
      guidance: [
        "introduce a value object for the repeated parameter signature",
        "extract the repeated call into a named helper",
        "check whether the repeated parameters form a domain concept",
      ],
    });
  }

  for (const entry of methods) {
    const { method, analysis, isStatic, line } = entry;
    if (isStatic || !method.name.startsWith("#")) continue;

    const constructedTypes = [
      ...new Set(
        analysis.constructedTypes.filter((typeName) =>
          !GLOBAL_OBJECTS.has(typeName) && typeName !== classInfo.name,
        ),
      ),
    ];
    if (constructedTypes.length === 0) continue;

    const callSites = callSitesByKey.get(entry.key) ?? [];
    const calledOnlyFromConstructor = callSites.length > 0
      && callSites.every((site) =>
        site.caller === `${classInfo.name}.constructor`,
      );
    if (!calledOnlyFromConstructor) continue;

    const exclusiveFields = new Set(
      analysis.ownFieldReads
        .map((read) => read.field)
        .filter((field) => {
          const readers = readersByField.get(field) ?? new Set();
          return readers.size === 1 && readers.has(method.name);
        }),
    );
    if (exclusiveFields.size === 0) continue;

    const classKey = `${classInfo.filePath}:${classInfo.name}`;
    const fieldTypes = fieldTypesByClass.get(classKey) ?? new Map();
    const constructorAssignments =
      constructorAssignmentsByClass.get(classKey) ?? [];
    const productFields = constructorAssignments
      .filter((assignment) => assignment.calleeName === method.name)
      .map((assignment) => ({
        fieldName: assignment.fieldName,
        type: fieldTypes.get(assignment.fieldName) ?? null,
        consumers: [...(readersByField.get(assignment.fieldName) ?? new Set())]
          .filter((reader) => reader !== method.name),
      }))
      .filter((assignment) => assignment.consumers.length > 0);

    const strongSignal = exclusiveFields.size >= 2
      && productFields.length > 0;
    const evidence = [
      `${method.name} is called only from the constructor (${callSites.length} call site${callSites.length === 1 ? "" : "s"})`,
      `${[...exclusiveFields].sort().join(", ")} read only by ${method.name}`,
      `constructs ${constructedTypes.join(", ")}`,
    ];

    if (productFields.length > 0) {
      evidence.push(
        productFields
          .map((product) =>
            `${product.fieldName}${product.type !== null ? ` (${product.type})` : ""} is assigned in the constructor and consumed by ${product.consumers.join(", ")}`,
          )
          .join("; "),
      );
    }

    for (const typeName of constructedTypes) {
      const sites = newCallSitesByType.get(typeName) ?? [];
      if (sites.length < 2) continue;
      const firstArguments = new Set(
        sites.map((site) =>
          normalizeExpressionText(site.argumentsText[0] ?? ""),
        ),
      );
      const lastArguments = new Set(
        sites.map((site) =>
          normalizeExpressionText(
            site.argumentsText[site.argumentsText.length - 1] ?? "",
          ),
        ),
      );
      const fixedParts = [];
      if (firstArguments.size === 1) {
        fixedParts.push(`${[...firstArguments][0]} first argument`);
      }
      if (lastArguments.size === 1) {
        fixedParts.push(`${[...lastArguments][0]} last argument`);
      }
      if (fixedParts.length > 0) {
        evidence.push(
          `${typeName} is constructed ${sites.length} times with a fixed ${fixedParts.join(" and ")}`,
        );
      }
      for (const site of sites) {
        evidence.push(`  ${site.filePath}:${site.line} in ${site.caller}`);
      }
    }

    problems.push({
      type: "hidden_factory",
      severity: strongSignal ? 3 : 2,
      title: "Hidden factory (constructor-only helper)",
      label: "Private helper",
      method: method.name,
      methods: [
        method.name,
        ...new Set(productFields.flatMap((product) => product.consumers)),
      ],
      line,
      evidence,
      guidance: [
        `extract a ${constructedTypes[0]} factory that receives the sources of ${[...exclusiveFields].sort().join(", ")} via its constructor and exposes create(cut); inject it into ${classInfo.name} and delete ${method.name} and the exclusive fields`,
        `or add a static ${constructedTypes[0]}.fromCut(...) and drop ${method.name} and the exclusive fields (keeps the sources as constructor parameters)`,
      ],
      expectedLcom: projectedLcomAfterRemoval(
        classInfo,
        methodsByKey,
        new Set([method.name]),
        exclusiveFields,
        passThrough.fields,
        methodAnalysisByKey,
      ),
    });
  }

  if (passThrough.fields.size > 0) {
    const fieldForwarders = passThrough.forwarders
      .filter((forwarder) => passThrough.fields.has(forwarder.field));
    problems.push({
      type: "pass_through_field",
      severity: 3,
      title: "Pass-through field (own constructor)",
      label: "Field",
      method: [...passThrough.fields].sort().join(", "),
      methods: [...new Set(fieldForwarders.map((forwarder) => forwarder.method))],
      line: null,
      evidence: [
        ...[...passThrough.fields].sort().map((field) =>
          `${field} is only read to construct another instance of its own class`,
        ),
        ...fieldForwarders.map((forwarder) =>
          `${forwarder.method} forwards ${forwarder.field} into its own constructor (line ${forwarder.line})`,
        ),
      ],
      guidance: [
        "remove the field if nothing observes it",
        "or move it to the context/configuration that actually consumes it",
        "check whether the class is mixing two responsibilities",
      ],
    });
  }

  const technicalCollaborator = detectTechnicalCollaboratorProblem(
    classInfo,
    fieldTypesByClass,
    interfaceMembersByFile,
    classMembersByKey,
    newCallSitesByType,
  );
  if (technicalCollaborator !== null) problems.push(technicalCollaborator);

  for (const { method, analysis, isStatic, line } of methods) {
    if (
      isStatic
      || method.name.startsWith("#")
      || analysis.isGenerator
      || (analysis.whileLoops ?? 0) === 0
      || (analysis.advanceCalls ?? 0) === 0
    ) {
      continue;
    }
    problems.push({
      type: "loop_stepping",
      severity: SEVERITY_WEIGHTS.loop_stepping,
      title: "Loop-driven stepping (extract an iterator)",
      method: method.name,
      methods: [method.name],
      line,
      evidence: [
        `${analysis.whileLoops} while loop(s)`,
        `${analysis.advanceCalls} advance()/next() call(s)`,
      ],
      guidance: [
        "move the stepping logic into an iterator/iterable (next() or [Symbol.iterator]())",
        "keep the orchestrator as a simple for...of drain over the iterable",
      ],
    });
  }

  for (const { method, analysis, line } of methods) {
    const writes = analysis.ownFieldWrites ?? [];
    if (
      method.name !== "[Symbol.iterator]"
      || !analysis.isGenerator
      || writes.length === 0
    ) {
      continue;
    }
    problems.push({
      type: "shared_iteration_state",
      severity: SEVERITY_WEIGHTS.shared_iteration_state,
      title: "Iteration state lives on the instance",
      method: method.name,
      methods: [method.name],
      line,
      evidence: writes.map((write) =>
        `#${write.field} is mutated inside the generator (line ${write.line})`,
      ),
      guidance: [
        "move the cursor/iteration state into local variables inside [Symbol.iterator]()",
        "keep only configuration fields on the instance so each iteration starts clean",
      ],
    });
  }

  for (const { method, analysis, isStatic, line } of methods) {
    const throws = analysis.throwStatements ?? [];
    const containsCalls = analysis.containsCalls ?? [];
    if (
      isStatic
      || method.name.startsWith("#")
      || throws.length === 0
      || containsCalls.length === 0
    ) {
      continue;
    }
    problems.push({
      type: "redundant_guard",
      severity: SEVERITY_WEIGHTS.redundant_guard,
      title: "Possible redundant containment guard",
      method: method.name,
      methods: [method.name],
      line,
      evidence: [
        `${throws.length} throw statement(s)`,
        `${containsCalls.length} contains()/includes() call(s)`,
        ...throws.map((entry) => `throw at line ${entry.line}: ${entry.text}`),
      ],
      guidance: [
        "verify the guarded value is not already guaranteed by construction; if it is, remove the guard",
        "keep preconditions only for inputs the caller can actually violate",
      ],
    });
  }

  for (const { method, isStatic, line } of methods) {
    if (
      isStatic
      || method.name.startsWith("#")
      || method.name === "[Symbol.iterator]"
    ) {
      continue;
    }
    const className = classInfo.name.toLowerCase();
    const methodName = method.name.toLowerCase();
    const redundant = methodName !== className
      && (
        methodName.includes(className)
        || className.startsWith(methodName)
        || methodName.endsWith(className)
      );
    if (!redundant) continue;

    problems.push({
      type: "redundant_method_name",
      severity: SEVERITY_WEIGHTS.redundant_method_name,
      title: "Method name repeats the class responsibility",
      method: method.name,
      methods: [method.name],
      line,
      evidence: [
        `${classInfo.name} already carries the semantics; ${method.name} repeats it`,
      ],
      guidance: [
        "rename the method to say only what it does",
        "for one-method classes prefer execute/test/resolve per the naming contract",
      ],
    });
  }

  return problems.sort((first, second) =>
    second.severity - first.severity
    || second.evidence.length - first.evidence.length
    || first.title.localeCompare(second.title),
  );
}

function groupSitesByFile(sites) {
  const grouped = new Map();
  for (const site of sites) {
    const lines = grouped.get(site.filePath) ?? [];
    lines.push(site.line);
    grouped.set(site.filePath, lines);
  }
  return grouped;
}

async function renderWorstPrompt() {
  const extractClassInfo = await loadExtractClassInfo();
  const classInfos = extractClassInfo();
  const {
    methodsByKey,
    callSitesByKey,
    parameterGroups,
    classLocationsByKey,
    dependenciesByFile,
    methodAnalysisByKey,
    fieldTypesByClass,
    constructorAssignmentsByClass,
    newCallSitesByType,
    interfaceMembersByFile,
    classMembersByKey,
  } = buildTypeScriptData();
  const duplicationByFile = await loadDuplicationByFile();
  const ranking = rankClasses(
    classInfos,
    callSitesByKey,
    methodsByKey,
    methodAnalysisByKey,
    parameterGroups,
    fieldTypesByClass,
    constructorAssignmentsByClass,
    newCallSitesByType,
    dependenciesByFile,
    interfaceMembersByFile,
    classMembersByKey,
    duplicationByFile,
  );
  const top = ranking[0];
  const { classInfo, excludedFields, problems, raw, subScores, overall } = top;
  const score = raw.cohesion;
  const location = classLocationsByKey.get(
    `${classInfo.filePath}:${classInfo.name}`,
  );
  const dominantDimension = [
    ["cohesion", subScores.cohesion],
    ["coupling", subScores.coupling],
    ["complexity", subScores.complexity],
    ["smells", subScores.smells],
    ["adaptation", subScores.adaptation],
  ].sort((first, second) => second[1] - first[1])[0][0];
  const maxSeverity = problems.length === 0
    ? 0
    : Math.max(...problems.map((problem) => problem.severity));
  const prioritizedProblems = problems.filter(
    (problem) => problem.severity === maxSeverity,
  );
  const relatedMethods = new Set(
    prioritizedProblems.flatMap((problem) => problem.methods ?? []),
  );

  const lines = [];
  lines.push("Role: software architect.");
  lines.push("");
  lines.push(
    "Objective: improve the class's worst-scoring OOP dimensions without changing observable behavior (same inputs -> same results).",
  );
  lines.push("");
  lines.push(
    "Scope: single step. Resolve exactly one prioritized problem, then stop. Do not continue to the next class, and do not fix any other problem in this class. You may address more than one problem only when they are so entangled that they cannot be resolved separately.",
  );
  lines.push("");
  lines.push("Prioritized problems:");
  if (prioritizedProblems.length === 0) {
    lines.push("  <none>");
  } else {
    prioritizedProblems.forEach((problem, index) => {
      const severity = problem.severity >= 3
        ? "HIGH"
        : problem.severity >= 2
          ? "MEDIUM"
          : "LOW";
      lines.push(`${index + 1}. [${severity}] ${problem.title}`);
      if (problem.method !== undefined && problem.method !== "") {
        const methodLocation = problem.line === null
          ? classInfo.filePath
          : `${classInfo.filePath}:${problem.line}`;
        lines.push(
          `   ${problem.label ?? "Method"}: ${problem.method} (${methodLocation})`,
        );
      }
      lines.push("   Evidence:");
      for (const evidence of problem.evidence) {
        lines.push(`   - ${evidence}`);
      }
      if (problem.guidance !== undefined && problem.guidance.length > 0) {
        lines.push("   Consider:");
        for (const hint of problem.guidance) {
          lines.push(`     - ${hint}`);
        }
      }
      if (problem.expectedLcom !== undefined) {
        lines.push(
          `   Expected LCOM96b: ${problem.expectedLcom.toFixed(3)}`,
        );
      }
    });
  }
  lines.push("");
  lines.push(`Class: ${classInfo.name} (${classInfo.filePath})`);
  if (location !== undefined) {
    lines.push(
      `Location: ${location.filePath}:${location.startLine}-${location.endLine}`,
    );
  }
  lines.push(`Current LCOM96b: ${score.toFixed(3)}`);
  lines.push(
    "LCOM96b = sum over fields of (methodCount - accessCount) / (fieldCount * methodCount); lower is better and 0 is fully cohesive.",
  );
  lines.push(`Overall quality score: ${overall.toFixed(3)} (higher is worse)`);
  lines.push(
    "  - cohesion: "
    + `${subScores.cohesion.toFixed(3)} (weight 0.30)`,
  );
  lines.push(
    "  - coupling: "
    + `${subScores.coupling.toFixed(3)} (weight 0.25)`,
  );
  lines.push(
    "  - complexity: "
    + `${subScores.complexity.toFixed(3)} (weight 0.20)`,
  );
  lines.push(
    "  - smells: "
    + `${subScores.smells.toFixed(3)} (weight 0.15)`,
  );
  lines.push(
    "  - adaptation: "
    + `${subScores.adaptation.toFixed(3)} (weight 0.10)`,
  );
  lines.push(`Dominant dimension: ${dominantDimension}`);

  lines.push("Method-field components:");
  const relatedComponents = cohesionComponents(
    classInfo,
    methodsByKey,
    excludedFields,
    methodAnalysisByKey,
  )
    .filter((component) =>
      component.some((method) => relatedMethods.has(method)),
    );
  if (relatedComponents.length === 0) {
    lines.push("  <none>");
  } else {
    for (const component of relatedComponents) {
      const fields = classInfo.fields
        .filter((field) => !excludedFields.has(field.name))
        .filter((field) =>
          field.accessedBy.some((method) => component.includes(method)),
        )
        .map((field) => field.name);
      lines.push(`  - methods: ${component.join(", ")}`);
      lines.push(`    fields: ${fields.join(", ") || "<none>"}`);
    }
  }

  const clumps = fieldClumps(classInfo, excludedFields)
    .filter((clump) =>
      clump.accessedBy.some((method) => relatedMethods.has(method)),
    );
  lines.push("Field data clumps:");
  if (clumps.length === 0) {
    lines.push("  <none>");
  } else {
    for (const clump of clumps) {
      lines.push(
        `  - ${clump.fields.join(", ")} used together by ${clump.accessedBy.join(", ")}`,
      );
    }
  }

  const callableMethodName = (callable) =>
    callable.includes(".") ? callable.slice(callable.lastIndexOf(".") + 1) : callable;
  const classParameterClumps = [...parameterGroups.entries()]
    .map(([key, entries]) => ({
      key,
      entries: entries.filter((entry) =>
        entry.filePath === classInfo.filePath
        && relatedMethods.has(callableMethodName(entry.callable)),
      ),
    }))
    .filter(({ entries }) => entries.length >= 2);
  lines.push("Parameter data clumps:");
  if (classParameterClumps.length === 0) {
    lines.push("  <none>");
  } else {
    for (const { key, entries } of classParameterClumps) {
      lines.push(`  - (${key}) [${entries.length} signatures]`);
      for (const entry of entries) {
        lines.push(
          `    ${entry.filePath}:${entry.line} in ${entry.callable}`,
        );
      }
    }
  }

  lines.push("Methods and call sites:");
  const relatedClassMethods = classInfo.methods.filter((method) =>
    relatedMethods.has(method.name),
  );
  for (const method of relatedClassMethods) {
    const key = `${classInfo.filePath}:${classInfo.name}:${method.name}`;
    const declaration = methodsByKey.get(key);
    const isStatic = declaration?.isStatic ?? false;
    const declarationText = declaration === undefined
      ? classInfo.filePath
      : `${declaration.filePath}:${declaration.line}`;
    const sites = callSitesByKey.get(key) ?? [];
    const productionSites = sites.filter((site) => !isTestFile(site.filePath));
    const testSites = sites.filter((site) => isTestFile(site.filePath));
    lines.push(
      `  - ${method.name}${isStatic ? " [static]" : ""} (${declarationText})`,
    );
    if (productionSites.length === 0) {
      lines.push("    production: <no usages>");
    } else {
      lines.push("    production:");
      for (const site of productionSites) {
        lines.push(
          `      ${site.filePath}:${site.line} in ${site.caller}`,
        );
      }
    }
    if (testSites.length > 0) {
      lines.push(`    tests (${testSites.length} usages):`);
      for (const [filePath, siteLines] of groupSitesByFile(testSites)) {
        lines.push(`      ${filePath}: ${siteLines.join(", ")}`);
      }
    }
  }

  const outgoing = (dependenciesByFile.get(classInfo.filePath) ?? [])
    .filter((entry) => !entry.isTypeOnly)
    .map((entry) => entry.specifier);
  const incoming = incomingDependencies(classInfo, dependenciesByFile);
  lines.push("- Dependencies:");
  lines.push(`  imports: ${outgoing.join(", ") || "<none>"}`);
  lines.push(`  imported by: ${incoming.join(", ") || "<none>"}`);

  lines.push("");
  lines.push(
    "Constraints: identical observable behavior; tests green (migrate callers if API changes); ESLint; no cycles; follow docs/code-conventions.md.",
  );
  lines.push("");
  lines.push(
    "Deliver a Markdown report with these sections: Diagnosis, Alternatives, Recommendation, Expected outcome, Verification.",
  );
  lines.push(
    "The fix must improve the worst-scoring dimension without regressing the others. Verification: npm run check, npm test, rerun analyzer, review uncovered edge cases, and add focused tests for any new class you introduce.",
  );

  process.stdout.write(lines.join("\n"));
  process.stdout.write("\n");
}

async function renderReport() {
  if (showWorstPrompt) {
    await renderWorstPrompt();
    return;
  }

  if (showDataClumps) {
    await renderDataClumps();
    return;
  }

  const extractClassInfo = await loadExtractClassInfo();
  const classInfos = extractClassInfo();
  const {
    methodsByKey,
    callSitesByKey,
    parameterGroups,
    methodAnalysisByKey,
    fieldTypesByClass,
    constructorAssignmentsByClass,
    newCallSitesByType,
    dependenciesByFile,
    interfaceMembersByFile,
    classMembersByKey,
  } = buildTypeScriptData();
  const duplicationByFile = await loadDuplicationByFile();
  const ranking = rankClasses(
    classInfos,
    callSitesByKey,
    methodsByKey,
    methodAnalysisByKey,
    parameterGroups,
    fieldTypesByClass,
    constructorAssignmentsByClass,
    newCallSitesByType,
    dependenciesByFile,
    interfaceMembersByFile,
    classMembersByKey,
    duplicationByFile,
  );
  const flaggedClasses = ranking.filter((entry) =>
    showAll || entry.overall >= threshold,
  );

  if (flaggedClasses.length === 0) {
    process.stdout.write(
      `All classes are below the overall quality threshold ${threshold}.\n`,
    );
    return;
  }

  for (const { classInfo, excludedFields, raw, overall } of flaggedClasses) {
    process.stdout.write(
      `\n${classInfo.name} (${classInfo.filePath})\n`,
    );
    process.stdout.write(`  Overall = ${overall.toFixed(3)}\n`);
    process.stdout.write(`  LCOM96b = ${raw.cohesion.toFixed(3)}\n`);
    if (raw.duplicatedTokens > 0) {
      process.stdout.write(
        `  Duplicated tokens = ${raw.duplicatedTokens}\n`,
      );
    }
    if (raw.technicalCollaborators > 0) {
      process.stdout.write(
        `  Technical collaborators: ${raw.technicalCollaborators}\n`,
      );
    }
    if (excludedFields.size > 0) {
      process.stdout.write(
        `  Pass-through fields: ${[...excludedFields].sort().join(", ")}\n`,
      );
    }

    process.stdout.write("  Method-field components:\n");
    for (const component of cohesionComponents(
      classInfo,
      methodsByKey,
      excludedFields,
      methodAnalysisByKey,
    )) {
      const fields = classInfo.fields
        .filter((field) => !excludedFields.has(field.name))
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

function printHelp() {
  process.stdout.write([
    "Usage: npm run analyze:oop -- [options]",
    "",
    "Analyzes TypeScript classes and reports OOP quality problems. With no",
    "options it lists every class whose overall quality score is at or above",
    "the threshold, sorted from worst to best.",
    "",
    "Options:",
    "  --threshold=<n>   Show classes with overall quality score >= <n>.",
    "                    Default: 0.35.",
    "  --all             Show every class, ignoring the threshold.",
    "  --data-clumps     Report field data clumps and parameter data clumps.",
    "  --skip-tests      Exclude test files from the parameter data clumps report.",
    "  --worst --prompt  Print the worst-ranked class as a prompt to follow.",
    "                    Both flags must be used together.",
    "  -h, --help        Show this help and exit.",
    "",
    "Scoring:",
    "  overall = 0.30 * cohesion + 0.25 * coupling + 0.20 * complexity",
    "            + 0.15 * smells + 0.10 * adaptation (each dimension",
    "            normalized to 0..1).",
    "  cohesion    = LCOM96b (field/method access fragmentation).",
    "  coupling    = dependency load (efferent/afferent) plus cycle penalty.",
    "  complexity  = decision branches and class size.",
    "  smells      = severity of detected OOP smells (orchestrator methods,",
    "                misplaced behavior, tramp collaborators, missing",
    "                abstractions, pass-through fields, hidden factories,",
    "                technical collaborators (adapters over private state),",
    "                cycles, high coupling, fragmented cohesion, complexity,",
    "                loop-driven stepping, shared iteration state, redundant",
    "                containment guards, and redundant method names).",
    "  adaptation  = technical collaborators (adapters over private state).",
    "  --worst --prompt prints the worst-ranked class as an actionable prompt.",
    "",
  ].join("\n"));
}

const isMain = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain && showHelp) {
  printHelp();
} else if (isMain) {
  await renderReport();
}
