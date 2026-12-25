import { createHash } from "node:crypto";
import { dirname, relative, resolve } from "node:path";
import ts from "typescript";
import type { CodeSymbol, ContractRef, SymbolKind } from "./types.ts";

const GLOBAL_OBJECTS = new Set([
  "Array",
  "JSON",
  "Math",
  "Number",
  "Object",
  "String",
  "console",
  "process",
]);

function isInsideSrc(filePath: string, projectRoot: string): boolean {
  const normalized = filePath.replaceAll("\\", "/");
  const srcPrefix = `${resolve(projectRoot, "src").replaceAll("\\", "/")}/`;
  return normalized.startsWith(srcPrefix)
    && !normalized.includes("/__tests__/");
}

function hash(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function isPrivateAccess(
  expression: ts.Expression,
): expression is ts.PropertyAccessExpression & { name: ts.PrivateIdentifier } {
  return ts.isPropertyAccessExpression(expression)
    && expression.expression.kind === ts.SyntaxKind.ThisKeyword
    && ts.isPrivateIdentifier(expression.name);
}

function describeCallee(expression: ts.Expression): string | null {
  if (ts.isIdentifier(expression)) {
    return `${expression.text}()`;
  }
  if (!ts.isPropertyAccessExpression(expression)) {
    return null;
  }

  const member = expression.name.text;
  const base = expression.expression;
  if (base.kind === ts.SyntaxKind.ThisKeyword) {
    return `this.${member}()`;
  }
  if (isPrivateAccess(base)) {
    return `${base.name.text}.${member}()`;
  }
  if (ts.isIdentifier(base)) {
    if (GLOBAL_OBJECTS.has(base.text)) return null;
    return `${base.text}.${member}()`;
  }
  if (ts.isPropertyAccessExpression(base)) {
    return `${base.name.text}.${member}()`;
  }
  return `${member}()`;
}

function isWriteTarget(node: ts.Expression): boolean {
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
    ].includes(parent.operatorToken.kind);
  }

  if (
    (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent))
    && parent.operand === node
  ) {
    return true;
  }

  return false;
}

function isCallee(node: ts.Expression): boolean {
  return ts.isCallExpression(node.parent)
    && node.parent.expression === node;
}

const SIDE_EFFECT_MEMBERS = new Set([
  "audit",
  "cache",
  "dispatch",
  "emit",
  "enqueue",
  "fire",
  "invalidate",
  "log",
  "notify",
  "publish",
  "record",
  "track",
]);

function calleeMember(callee: string): string | null {
  const match = callee.match(/(?:\.)?([A-Za-z0-9_$]+)\($/);
  return match?.[1] ?? null;
}

function describeExpr(node: ts.Expression): string {
  if (node.kind === ts.SyntaxKind.ThisKeyword) return "this";
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isNumericLiteral(node)) return node.text;
  if (ts.isStringLiteral(node)) return node.getText();
  if (node.kind === ts.SyntaxKind.TrueKeyword) return "true";
  if (node.kind === ts.SyntaxKind.FalseKeyword) return "false";
  if (node.kind === ts.SyntaxKind.NullKeyword) return "null";
  if (ts.isArrayLiteralExpression(node)) {
    return `[${node.elements.map(describeExpr).join(", ")}]`;
  }
  if (ts.isObjectLiteralExpression(node)) {
    const properties = node.properties.map((property) => {
      if (
        ts.isPropertyAssignment(property)
        && (
          ts.isIdentifier(property.name)
          || ts.isStringLiteral(property.name)
          || ts.isNumericLiteral(property.name)
        )
      ) {
        return `${property.name.text}: ${describeExpr(property.initializer)}`;
      }
      return property.getText();
    });
    return `{ ${properties.join(", ")} }`;
  }
  if (ts.isPropertyAccessExpression(node)) {
    const member = node.name.text;
    if (node.expression.kind === ts.SyntaxKind.ThisKeyword) return member;
    return `${describeExpr(node.expression)}.${member}`;
  }
  if (ts.isCallExpression(node)) {
    const args = node.arguments.map(describeExpr).join(", ");
    return `${describeExpr(node.expression)}(${args})`;
  }
  if (ts.isNewExpression(node)) {
    const args = (node.arguments ?? []).map(describeExpr).join(", ");
    return `new ${describeExpr(node.expression)}(${args})`;
  }
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.getText();
    return `${describeExpr(node.left)} ${operator} ${describeExpr(node.right)}`;
  }
  if (ts.isParenthesizedExpression(node)) {
    return `(${describeExpr(node.expression)})`;
  }
  if (ts.isElementAccessExpression(node)) {
    return `${describeExpr(node.expression)}[${describeExpr(node.argumentExpression)}]`;
  }
  if (ts.isPrefixUnaryExpression(node)) {
    const operator = node.operator === ts.SyntaxKind.MinusToken
      ? "-"
      : node.operator === ts.SyntaxKind.ExclamationToken
        ? "!"
        : node.operator === ts.SyntaxKind.PlusToken
          ? "+"
          : node.operator === ts.SyntaxKind.TildeToken
            ? "~"
            : "";
    return `${operator}${describeExpr(node.operand)}`;
  }
  return node.getText();
}

function isBailExpression(node: ts.Expression): boolean {
  return node.kind === ts.SyntaxKind.NullKeyword
    || node.kind === ts.SyntaxKind.UndefinedKeyword
    || node.kind === ts.SyntaxKind.FalseKeyword
    || node.kind === ts.SyntaxKind.TrueKeyword
    || ts.isNumericLiteral(node);
}

function doneObjectInfo(
  node: ts.Expression,
): { done: boolean; valueText: string } | null {
  if (!ts.isObjectLiteralExpression(node)) return null;
  let done: boolean | null = null;
  let valueText: string | null = null;
  for (const property of node.properties) {
    if (
      ts.isPropertyAssignment(property)
      && (
        ts.isIdentifier(property.name)
        || ts.isStringLiteral(property.name)
      )
    ) {
      if (property.name.text === "done") {
        if (property.initializer.kind === ts.SyntaxKind.TrueKeyword) {
          done = true;
        } else if (property.initializer.kind === ts.SyntaxKind.FalseKeyword) {
          done = false;
        }
      }
      if (property.name.text === "value") {
        valueText = describeExpr(property.initializer);
      }
    }
  }
  if (done === null) return null;
  return { done, valueText: valueText ?? "undefined" };
}

function findReturnStatement(node: ts.Node): ts.ReturnStatement | null {
  let found: ts.ReturnStatement | null = null;
  const walk = (child: ts.Node): void => {
    if (found !== null) return;
    if (child !== node && ts.isFunctionLike(child)) return;
    if (child !== node && (ts.isIfStatement(child) || ts.isSwitchStatement(child))) {
      return;
    }
    if (ts.isReturnStatement(child)) {
      found = child;
      return;
    }
    ts.forEachChild(child, walk);
  };
  walk(node);
  return found;
}

function iteratorNextDescription(node: ts.MethodDeclaration): string | null {
  if (
    node.name.getText() !== "next"
    || node.body === undefined
    || !ts.isBlock(node.body)
  ) {
    return null;
  }

  let exhaustedCondition: string | null = null;
  let doneFalseValue: string | null = null;
  const setup: Array<
    { kind: "declare" | "assign"; name: string; rhs: string }
  > = [];

  for (const statement of node.body.statements) {
    if (ts.isIfStatement(statement) && statement.elseStatement === undefined) {
      const ret = findReturnStatement(statement.thenStatement);
      if (ret?.expression !== undefined) {
        const info = doneObjectInfo(ret.expression);
        if (info?.done === true) {
          exhaustedCondition = describeExpr(statement.expression);
        }
      }
    } else if (
      ts.isReturnStatement(statement)
      && statement.expression !== undefined
    ) {
      const info = doneObjectInfo(statement.expression);
      if (info !== null && !info.done) {
        doneFalseValue = info.valueText;
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (
          ts.isIdentifier(declaration.name)
          && declaration.initializer !== undefined
        ) {
          setup.push({
            kind: "declare",
            name: declaration.name.text,
            rhs: describeExpr(declaration.initializer),
          });
        }
      }
    } else if (ts.isExpressionStatement(statement)) {
      const expression = statement.expression;
      if (
        ts.isBinaryExpression(expression)
        && expression.operatorToken.kind === ts.SyntaxKind.EqualsToken
        && isPrivateAccess(expression.left)
      ) {
        setup.push({
          kind: "assign",
          name: expression.left.name.text,
          rhs: describeExpr(expression.right),
        });
      }
    }
  }

  if (exhaustedCondition === null && doneFalseValue === null) return null;

  const parts: string[] = [];
  if (exhaustedCondition !== null) {
    parts.push(`Returns { done: true } when ${exhaustedCondition}`);
  }
  const flowParts = setup.map((entry) =>
    entry.kind === "declare"
      ? `captures ${entry.rhs} as ${entry.name}`
      : entry.rhs.endsWith(".advance()")
        ? `advances ${entry.name}`
        : `sets ${entry.name} to ${entry.rhs}`,
  );
  if (flowParts.length > 0) {
    const [first, ...rest] = flowParts;
    const capitalized = first[0].toUpperCase() + first.slice(1);
    parts.push(rest.length > 0 ? `${capitalized}, ${rest.join(", ")}` : capitalized);
  }
  if (doneFalseValue !== null) {
    parts.push(`Returns { done: false, value: ${doneFalseValue} } otherwise`);
  }
  return `${parts.join(".\n")}.`;
}

function consequentEffect(
  node: ts.Node,
): { kind: "return" | "throw"; text: string } | null {
  let found: { kind: "return" | "throw"; text: string } | null = null;

  const walk = (child: ts.Node): void => {
    if (found !== null) return;
    if (child !== node && ts.isFunctionLike(child)) return;
    if (child !== node && (ts.isIfStatement(child) || ts.isSwitchStatement(child))) {
      return;
    }
    if (ts.isReturnStatement(child)) {
      found = {
        kind: "return",
        text: child.expression !== undefined
          ? describeExpr(child.expression)
          : "nothing",
      };
      return;
    }
    if (ts.isThrowStatement(child)) {
      found = { kind: "throw", text: describeExpr(child.expression) };
      return;
    }
    ts.forEachChild(child, walk);
  };

  walk(node);
  return found;
}

function selectionDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  const statements = node.body.statements;
  if (statements.length < 2) return null;

  const pendingSetup: string[] = [];
  const branches: string[] = [];
  let fallback: string | null = null;
  let seenBranch = false;

  for (const statement of statements) {
    if (ts.isVariableStatement(statement)) {
      if (fallback !== null) return null;
      const setup = describeVariableStatement(statement);
      if (setup !== null) pendingSetup.push(setup);
    } else if (ts.isExpressionStatement(statement)) {
      if (fallback !== null) return null;
      pendingSetup.push(actionPhrase(describeExpr(statement.expression)));
    } else if (ts.isIfStatement(statement)) {
      if (statement.elseStatement !== undefined) return null;
      if (fallback !== null) return null;
      const effect = consequentEffect(statement.thenStatement);
      if (effect === null) return null;
      const condition = describeExpr(statement.expression);
      const effectText = effect.kind === "return"
        ? `Returns ${effect.text}`
        : `Throws ${effect.text}`;
      const setupText = pendingSetup.join(", ");
      pendingSetup.length = 0;
      branches.push(
        setupText.length === 0
          ? `${effectText} when ${condition}`
          : seenBranch
            ? `${capitalize(setupText)}.\n${effectText} when ${condition}`
            : `First ${setupText}.\n${effectText} when ${condition}`,
      );
      seenBranch = true;
    } else if (ts.isThrowStatement(statement)) {
      if (fallback !== null || branches.length === 0) return null;
      const setupText = pendingSetup.join(", ");
      pendingSetup.length = 0;
      fallback = setupText.length === 0
        ? `Otherwise throws ${describeExpr(statement.expression)}`
        : `Otherwise ${setupText} and throws ${describeExpr(statement.expression)}`;
    } else if (ts.isReturnStatement(statement)) {
      if (fallback !== null || branches.length === 0) return null;
      const setupText = pendingSetup.join(", ");
      pendingSetup.length = 0;
      const value = statement.expression !== undefined
        ? describeExpr(statement.expression)
        : "nothing";
      fallback = setupText.length === 0
        ? `Otherwise returns ${value}`
        : `Otherwise ${setupText} and returns ${value}`;
    } else {
      return null;
    }
  }

  if (branches.length === 0 || fallback === null) return null;
  return `${[...branches, fallback].join(".\n")}.`;
}

function switchDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  const statements = node.body.statements;
  if (statements.length !== 1 || !ts.isSwitchStatement(statements[0])) {
    return null;
  }

  const parts: string[] = [];
  for (const clause of statements[0].caseBlock.clauses) {
    const effect = consequentEffect(clause);
    if (effect === null) return null;
    if (ts.isCaseClause(clause)) {
      const label = describeExpr(clause.expression);
      parts.push(
        effect.kind === "return"
          ? `Returns ${effect.text} for case ${label}`
          : `Throws ${effect.text} for case ${label}`,
      );
    } else {
      parts.push(
        effect.kind === "return"
          ? `Otherwise returns ${effect.text}`
          : `Otherwise throws ${effect.text}`,
      );
    }
  }

  return parts.length === 0 ? null : `${parts.join(".\n")}.`;
}

function validatorDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  const statements = node.body.statements;
  if (statements.length < 2) return null;

  const requirements: string[] = [];
  for (let index = 0; index < statements.length - 1; index++) {
    const statement = statements[index];
    if (!ts.isIfStatement(statement) || statement.elseStatement !== undefined) {
      return null;
    }
    const effect = consequentEffect(statement.thenStatement);
    if (effect === null || effect.kind !== "return" || effect.text !== "false") {
      return null;
    }
    const condition = describeExpr(statement.expression);
    requirements.push(
      condition.startsWith("!")
        ? condition.slice(1)
        : `not ${condition}`,
    );
  }

  const last = statements[statements.length - 1];
  if (!ts.isReturnStatement(last)) return null;
  if (last.expression === undefined || describeExpr(last.expression) !== "true") {
    return null;
  }

  return `Returns whether all of ${requirements.join(" and ")} hold.`;
}

function branchEffect(
  statement: ts.IfStatement,
): { conditions: string[]; actions: string[] } | null {
  const conditions: string[] = [describeExpr(statement.expression)];
  const actions: string[] = [];
  let foundReturn = false;
  let invalid = false;

  const walk = (child: ts.Node): void => {
    if (foundReturn || invalid) return;
    if (ts.isFunctionLike(child)) return;
    if (ts.isIfStatement(child)) {
      if (child.elseStatement !== undefined) {
        invalid = true;
        return;
      }
      conditions.push(describeExpr(child.expression));
      walk(child.thenStatement);
      return;
    }
    if (ts.isReturnStatement(child)) {
      foundReturn = true;
      return;
    }
    if (ts.isExpressionStatement(child)) {
      actions.push(describeExpr(child.expression));
    }
    ts.forEachChild(child, walk);
  };

  walk(statement.thenStatement);
  if (invalid || !foundReturn) return null;
  return { conditions, actions };
}

function actionPhrase(action: string): string {
  const push = action.match(/^(.+)\.push\((.+)\)$/);
  if (push !== null) {
    return `pushes ${push[2]} into ${push[1]}`;
  }
  if (action.includes(" = ")) {
    return `sets ${action.replace(" = ", " to ")}`;
  }
  if (action.endsWith(")")) {
    return `calls ${action}`;
  }
  return `runs ${action}`;
}

function bindingNames(
  pattern: ts.ArrayBindingPattern | ts.ObjectBindingPattern,
): string[] {
  const names: string[] = [];
  for (const element of pattern.elements) {
    if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) {
      names.push(element.name.text);
    }
  }
  return names;
}

function describeDeclaration(
  declaration: ts.VariableDeclaration,
): string | null {
  if (declaration.initializer === undefined) return null;
  if (ts.isIdentifier(declaration.name)) {
    return `initializes ${declaration.name.text} to ${describeExpr(declaration.initializer)}`;
  }
  if (
    ts.isArrayBindingPattern(declaration.name)
    || ts.isObjectBindingPattern(declaration.name)
  ) {
    const names = bindingNames(declaration.name);
    if (names.length > 0) {
      return `destructures ${describeExpr(declaration.initializer)} into ${
        names.join(" and ")
      }`;
    }
  }
  return null;
}

function compactInitializations(
  declarations: readonly ts.VariableDeclaration[],
): string | null {
  const pairs: string[] = [];
  for (const declaration of declarations) {
    if (
      declaration.initializer === undefined
      || !ts.isIdentifier(declaration.name)
    ) {
      return null;
    }
    pairs.push(
      `${declaration.name.text} = ${describeExpr(declaration.initializer)}`,
    );
  }
  if (pairs.length < 2) return null;
  return `Let ${pairs.join(", ")}`;
}

function describeVariableStatement(
  statement: ts.VariableStatement,
): string | null {
  const compact = compactInitializations(
    statement.declarationList.declarations,
  );
  if (compact !== null) return compact;

  const parts: string[] = [];
  for (const declaration of statement.declarationList.declarations) {
    const text = describeDeclaration(declaration);
    if (text !== null) parts.push(text);
  }
  return parts.length === 0 ? null : parts.join(", ");
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text[0].toUpperCase() + text.slice(1);
}

function conditionalFlowDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  const statements = node.body.statements;
  if (statements.length < 2) return null;

  const last = statements[statements.length - 1];
  if (!ts.isExpressionStatement(last)) return null;
  const fallback = describeExpr(last.expression);

  const branches: string[] = [];
  const pendingSetup: string[] = [];
  for (let index = 0; index < statements.length - 1; index++) {
    const statement = statements[index];
    if (ts.isVariableStatement(statement)) {
      const setup = describeVariableStatement(statement);
      if (setup !== null) pendingSetup.push(setup);
      continue;
    }
    if (!ts.isIfStatement(statement)) continue;
    if (statement.elseStatement !== undefined) return null;
    const effect = branchEffect(statement);
    if (effect === null) return null;
    const phrases = [
      ...pendingSetup,
      ...(effect.actions.length === 0
        ? ["does something"]
        : effect.actions.map(actionPhrase)),
    ];
    pendingSetup.length = 0;
    const joined = phrases.join(", then ");
    const phrase = joined[0].toUpperCase() + joined.slice(1);
    branches.push(`${phrase} when ${effect.conditions.join(" and ")}`);
  }

  if (branches.length === 0) return null;
  return `${branches.join(".\n")}.\nOtherwise ${fallback}.`;
}

function linearSequenceDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  if (node.body.statements.length === 0) return null;

  const actions: string[] = [];
  for (const statement of node.body.statements) {
    if (ts.isExpressionStatement(statement)) {
      actions.push(actionPhrase(describeExpr(statement.expression)));
    } else if (ts.isVariableStatement(statement)) {
      const setup = describeVariableStatement(statement);
      if (setup === null) return null;
      actions.push(setup);
    } else {
      return null;
    }
  }

  return `${capitalize(actions.join(", "))}.`;
}

function blockActions(node: ts.Node): string[] {
  const actions: string[] = [];
  const walk = (child: ts.Node): void => {
    if (child !== node && ts.isFunctionLike(child)) return;
    if (child !== node && (ts.isIfStatement(child) || ts.isSwitchStatement(child))) {
      return;
    }
    if (ts.isExpressionStatement(child)) {
      actions.push(describeExpr(child.expression));
    }
    ts.forEachChild(child, walk);
  };
  walk(node);
  return actions;
}

function describeBlock(block: ts.Block): string[] {
  const phrases: string[] = [];
  let pendingDeclarations: ts.VariableDeclaration[] = [];

  const flush = (): void => {
    if (pendingDeclarations.length === 0) return;
    const compact = compactInitializations(pendingDeclarations);
    const text = compact
      ?? pendingDeclarations
        .map((declaration) => describeDeclaration(declaration))
        .filter((phrase): phrase is string => phrase !== null)
        .join(", ");
    if (text.length > 0) phrases.push(text);
    pendingDeclarations = [];
  };

  for (const statement of block.statements) {
    if (ts.isVariableStatement(statement)) {
      pendingDeclarations.push(...statement.declarationList.declarations);
      continue;
    }
    flush();

    if (ts.isIfStatement(statement)) {
      const condition = describeExpr(statement.expression);
      const thenActions = blockActions(statement.thenStatement);
      if (statement.elseStatement !== undefined) {
        const elseActions = blockActions(statement.elseStatement);
        const thenText = thenActions.map(actionPhrase).join(", ") || "does nothing";
        const elseText = elseActions.map(actionPhrase).join(", ") || "does nothing";
        phrases.push(`if ${condition}, ${thenText}, else ${elseText}`);
      } else {
        phrases.push(
          thenActions.length > 0
            ? `if ${condition}, ${thenActions.map(actionPhrase).join(", ")}`
            : `checks ${condition}`,
        );
      }
    } else if (ts.isExpressionStatement(statement)) {
      phrases.push(actionPhrase(describeExpr(statement.expression)));
    } else if (ts.isReturnStatement(statement)) {
      phrases.push(
        statement.expression !== undefined
          ? `returns ${describeExpr(statement.expression)}`
          : "returns nothing",
      );
    } else if (ts.isThrowStatement(statement)) {
      phrases.push(`throws ${describeExpr(statement.expression)}`);
    } else {
      phrases.push("does more work");
    }
  }

  flush();
  return phrases;
}

function bodyOrderDescription(node: ts.MethodDeclaration): string | null {
  if (node.body === undefined || !ts.isBlock(node.body)) return null;
  if (node.body.statements.length === 0) return null;

  const parts: string[] = [];
  let pendingDeclarations: ts.VariableDeclaration[] = [];

  const loopBody = (body: ts.Statement): string => {
    if (!ts.isBlock(body)) return "";
    const phrases = describeBlock(body);
    return phrases.length > 0 ? `:\n  ${phrases.join(",\n  ")}` : "";
  };

  const flushSetup = (): void => {
    if (pendingDeclarations.length === 0) return;
    const compact = compactInitializations(pendingDeclarations);
    const text = compact
      ?? pendingDeclarations
        .map((declaration) => describeDeclaration(declaration))
        .filter((phrase): phrase is string => phrase !== null)
        .join(", ");
    if (text.length > 0) {
      parts.push(capitalize(text));
    }
    pendingDeclarations = [];
  };

  for (const statement of node.body.statements) {
    if (ts.isVariableStatement(statement)) {
      pendingDeclarations.push(...statement.declarationList.declarations);
      continue;
    }

    flushSetup();

    if (ts.isIfStatement(statement)) {
      const effect = consequentEffect(statement.thenStatement);
      if (effect !== null && statement.elseStatement === undefined) {
        const condition = describeExpr(statement.expression);
        parts.push(
          effect.kind === "return"
            ? `Returns ${effect.text} when ${condition}`
            : `Throws ${effect.text} when ${condition}`,
        );
      } else {
        const actions = blockActions(statement.thenStatement);
        const condition = describeExpr(statement.expression);
        parts.push(
          actions.length > 0
            ? `If ${condition}, ${actions.map(actionPhrase).join(", ")}`
            : `Checks ${condition}`,
        );
      }
    } else if (ts.isWhileStatement(statement)) {
      parts.push(
        `Iterates while ${describeExpr(statement.expression)}${loopBody(statement.statement)}`,
      );
    } else if (ts.isForStatement(statement)) {
      parts.push(
        statement.condition !== undefined
          ? `Iterates while ${describeExpr(statement.condition)}${loopBody(statement.statement)}`
          : `Iterates${loopBody(statement.statement)}`,
      );
    } else if (ts.isForOfStatement(statement)) {
      parts.push(
        `Iterates over ${describeExpr(statement.expression)}${loopBody(statement.statement)}`,
      );
    } else if (ts.isForInStatement(statement)) {
      parts.push(
        `Iterates over ${describeExpr(statement.expression)}${loopBody(statement.statement)}`,
      );
    } else if (ts.isReturnStatement(statement)) {
      parts.push(
        statement.expression !== undefined
          ? `Returns ${describeExpr(statement.expression)}`
          : "Returns nothing",
      );
    } else if (ts.isThrowStatement(statement)) {
      parts.push(`Throws ${describeExpr(statement.expression)}`);
    } else if (ts.isExpressionStatement(statement)) {
      parts.push(capitalize(actionPhrase(describeExpr(statement.expression))));
    } else if (ts.isSwitchStatement(statement)) {
      parts.push(`Switches on ${describeExpr(statement.expression)}`);
    } else {
      parts.push("Does more work");
    }
  }

  flushSetup();
  return parts.length === 0 ? null : `${parts.join(".\n")}.`;
}

function summarizeMethodBody(
  node: ts.MethodDeclaration,
): { behavior: string; hints: string[] } {
  const calls: string[] = [];
  const constructed: string[] = [];
  const reads = new Set<string>();
  const writes = new Set<string>();
  const assignments: string[] = [];
  const checks: string[] = [];
  const loops: string[] = [];
  const returnValues: string[] = [];
  const localWrites = new Set<string>();
  const paramNames = new Set(
    node.parameters
      .map((parameter) => parameter.name)
      .filter((name): name is ts.Identifier => ts.isIdentifier(name))
      .map((name) => name.text),
  );
  let returnsElementInLoop = false;
  let pushes = false;
  let pushInLoop = false;
  let pushUnderIf = false;
  let pushTransformed = false;
  let invokesParam = false;
  let lowLevel = false;
  let hasReturn = false;
  let hasThrow = false;

  const isLoop = (child: ts.Node): boolean =>
    ts.isForStatement(child)
    || ts.isForInStatement(child)
    || ts.isForOfStatement(child)
    || ts.isWhileStatement(child);

  const visit = (child: ts.Node): void => {
    if (ts.isFunctionLike(child)) return;

    if (ts.isCallExpression(child)) {
      const callee = describeCallee(child.expression);
      if (callee !== null) calls.push(callee);
      if (
        ts.isPropertyAccessExpression(child.expression)
        && child.expression.name.text === "push"
      ) {
        pushes = true;
        const firstArg = child.arguments[0];
        pushTransformed = firstArg !== undefined && !ts.isIdentifier(firstArg);
        let parent = child.parent;
        while (parent !== undefined && !ts.isFunctionLike(parent)) {
          if (isLoop(parent)) pushInLoop = true;
          if (ts.isIfStatement(parent)) pushUnderIf = true;
          parent = parent.parent;
        }
      }
      if (
        ts.isIdentifier(child.expression)
        && paramNames.has(child.expression.text)
      ) {
        invokesParam = true;
      }
    } else if (ts.isNewExpression(child)) {
      constructed.push(child.expression.getText());
    } else if (ts.isBinaryExpression(child)) {
      const operator = child.operatorToken.kind;
      if (
        [
          ts.SyntaxKind.EqualsToken,
          ts.SyntaxKind.PlusEqualsToken,
          ts.SyntaxKind.MinusEqualsToken,
          ts.SyntaxKind.AsteriskEqualsToken,
          ts.SyntaxKind.SlashEqualsToken,
          ts.SyntaxKind.PercentEqualsToken,
          ts.SyntaxKind.AmpersandEqualsToken,
          ts.SyntaxKind.BarEqualsToken,
          ts.SyntaxKind.CaretEqualsToken,
          ts.SyntaxKind.LessThanLessThanEqualsToken,
          ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
          ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
        ].includes(operator)
        && ts.isIdentifier(child.left)
      ) {
        localWrites.add(child.left.text);
      }
      if (
        [
          ts.SyntaxKind.AmpersandToken,
          ts.SyntaxKind.BarToken,
          ts.SyntaxKind.CaretToken,
          ts.SyntaxKind.LessThanLessThanToken,
          ts.SyntaxKind.GreaterThanGreaterThanToken,
          ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
          ts.SyntaxKind.AmpersandEqualsToken,
          ts.SyntaxKind.BarEqualsToken,
          ts.SyntaxKind.CaretEqualsToken,
          ts.SyntaxKind.LessThanLessThanEqualsToken,
          ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
          ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
        ].includes(operator)
      ) {
        lowLevel = true;
      }
    } else if (
      (ts.isPrefixUnaryExpression(child) || ts.isPostfixUnaryExpression(child))
      && (child.operator === ts.SyntaxKind.PlusPlusToken
        || child.operator === ts.SyntaxKind.MinusMinusToken)
      && ts.isIdentifier(child.operand)
    ) {
      localWrites.add(child.operand.text);
    } else if (
      ts.isPrefixUnaryExpression(child)
      && child.operator === ts.SyntaxKind.TildeToken
    ) {
      lowLevel = true;
    } else if (
      ts.isPropertyAccessExpression(child)
      && isPrivateAccess(child)
      && !isCallee(child)
    ) {
      const field = child.name.text;
      if (isWriteTarget(child)) {
        writes.add(field);
      } else {
        reads.add(field);
      }
    } else if (ts.isReturnStatement(child)) {
      hasReturn = true;
      if (child.expression !== undefined) {
        returnValues.push(describeExpr(child.expression));
      }
      if (
        child.expression !== undefined
        && !isBailExpression(child.expression)
      ) {
        let parent = child.parent;
        while (parent !== undefined && !ts.isFunctionLike(parent)) {
          if (isLoop(parent)) {
            returnsElementInLoop = true;
            break;
          }
          parent = parent.parent;
        }
      }
    } else if (ts.isThrowStatement(child)) {
      hasThrow = true;
    } else if (ts.isVariableDeclaration(child)) {
      const declaration = describeDeclaration(child);
      if (declaration !== null) assignments.push(declaration);
    } else if (ts.isIfStatement(child)) {
      checks.push(describeExpr(child.expression));
    } else if (ts.isWhileStatement(child)) {
      loops.push(`while ${describeExpr(child.expression)}`);
    } else if (ts.isForStatement(child)) {
      loops.push(
        child.condition !== undefined
          ? `for ${describeExpr(child.condition)}`
          : "for loop",
      );
    } else if (ts.isForInStatement(child)) {
      loops.push(`for-in ${describeExpr(child.expression)}`);
    } else if (ts.isForOfStatement(child)) {
      loops.push(`for-of ${describeExpr(child.expression)}`);
    } else if (ts.isSwitchStatement(child)) {
      checks.push(`switch ${describeExpr(child.expression)}`);
    }

    ts.forEachChild(child, visit);
  };

  visit(node.body ?? node);

  const patterns: string[] = [];
  if (returnsElementInLoop) patterns.push("returns inside a loop (find-like)");
  if (pushes) patterns.push("pushes into a collection (collect-like)");
  if (invokesParam) patterns.push("invokes a callback parameter (traverse-like)");

  const baseName = node.name.getText().replace(/^#/, "");
  const hints: string[] = [];
  const ownCalls = calls.filter((call) => call.startsWith("this."));
  const foreignCalls = calls.filter((call) => !call.startsWith("this."));
  const delegation = foreignCalls.length >= 1
    && foreignCalls.length <= 2
    && ownCalls.length === 0
    && constructed.length === 0
    && writes.size === 0
    && checks.length === 0
    && loops.length === 0
    && assignments.length === 0
    && !hasThrow;

  if (delegation) hints.push("delegation");
  if (calls.includes(`this.${node.name.getText()}()`)) {
    hints.push("recursive");
  }
  if (invokesParam) hints.push("callback");
  if (lowLevel) hints.push("low_level");
  if (
    calls.some((call) => {
      const member = calleeMember(call);
      return member !== null && SIDE_EFFECT_MEMBERS.has(member);
    })
  ) {
    hints.push("side_effects");
  }
  if (new Set(calls).size > 3) hints.push("orchestrator");

  const onlyReadField = [...reads][0];
  const booleanReturn = returnValues.length === 1
    && /(&&|\|\||===|!==|<=|>=|<|>|!)/.test(returnValues[0]);
  const validator = validatorDescription(node);
  const selection = selectionDescription(node);
  const switchText = switchDescription(node);
  const iteratorText = iteratorNextDescription(node);
  const conditionalFlow = conditionalFlowDescription(node);
  const linear = linearSequenceDescription(node);
  const bodyOrder = bodyOrderDescription(node);
  const cachedField = [...writes].find((field) =>
    reads.has(field)
    && returnValues.length === 1
    && returnValues[0] === field
    && checks.length > 0
    && !hasThrow,
  );
  const accumulatorVar = localWrites.size === 1
    ? [...localWrites][0]
    : null;
  const isAccumulator = accumulatorVar !== null
    && loops.length > 0
    && hasReturn
    && returnValues.length === 1
    && returnValues[0] === accumulatorVar
    && !hasThrow;

  let behavior: string;
  if (
    returnValues.length === 0
    && calls.length === 0
    && constructed.length === 0
    && reads.size === 0
    && writes.size === 0
    && checks.length === 0
    && loops.length === 0
    && assignments.length === 0
  ) {
    behavior = "does nothing";
  } else if (validator !== null) {
    behavior = validator;
  } else if (selection !== null) {
    behavior = selection;
  } else if (switchText !== null) {
    behavior = switchText;
  } else if (
    hasReturn
    && returnValues.length === 1
    && returnValues[0] === "this"
    && writes.size > 0
    && !hasThrow
  ) {
    behavior = `Updates ${[...writes].join(" and ")} and returns this for chaining.`;
  } else if (cachedField !== undefined) {
    behavior = `Returns ${cachedField}, computing and caching it when unset.`;
  } else if (iteratorText !== null) {
    behavior = iteratorText;
  } else if (
    baseName === "[Symbol.iterator]"
    && hasReturn
    && returnValues[0] === "this"
  ) {
    behavior = "Returns this iterator.";
  } else if (
    hasReturn
    && returnValues.length === 1
    && reads.size === 1
    && returnValues[0] === onlyReadField
    && calls.length === 0
    && constructed.length === 0
    && writes.size === 0
    && assignments.length === 0
    && checks.length === 0
    && loops.length === 0
    && !hasThrow
  ) {
    behavior = `Returns the ${onlyReadField} field.`;
  } else if (
    hasReturn
    && returnValues.length === 1
    && calls.length >= 1
    && assignments.length === 0
    && checks.length === 0
    && loops.length === 0
    && writes.size === 0
    && constructed.length === 0
    && !hasThrow
  ) {
    behavior = `Returns ${returnValues[0]}.`;
  } else if (
    constructed.length === 1
    && hasReturn
    && checks.length === 0
    && loops.length === 0
    && writes.size === 0
  ) {
    behavior = `Creates and returns a new ${constructed[0]}.`;
  } else if (returnsElementInLoop) {
    behavior = checks.length > 0
      ? `Searches for an element where ${checks.join(" and ")}.`
      : "Searches for an element and returns the first match.";
  } else if (pushes && pushInLoop) {
    const loopText = loops.join(", ");
    if (pushUnderIf) {
      behavior = `Iterates ${loopText} and filters the matching items.`;
    } else if (pushTransformed) {
      behavior = `Iterates ${loopText} and maps each item.`;
    } else {
      behavior = `Iterates ${loopText} and collects the items.`;
    }
  } else if (isAccumulator) {
    behavior = `Accumulates ${accumulatorVar} while iterating ${loops.join(", ")}.`;
  } else if (hasThrow && checks.length > 0) {
    behavior = `Validates ${checks.join(" and ")} and throws when it fails.`;
  } else if (booleanReturn) {
    behavior = `Returns whether ${returnValues[0]}.`;
  } else if (conditionalFlow !== null) {
    behavior = conditionalFlow;
  } else if (linear !== null) {
    behavior = linear;
  } else {
    behavior = bodyOrder ?? "does something";
  }

  return {
    behavior,
    hints,
  };
}

function methodSignature(node: ts.MethodDeclaration, checker: ts.TypeChecker): string {
  const modifiers = ts.canHaveModifiers(node)
    ? ts.getModifiers(node) ?? []
    : [];
  const isStatic = modifiers.some((modifier) =>
    modifier.kind === ts.SyntaxKind.StaticKeyword,
  );
  const signature = checker.getSignatureFromDeclaration(node);
  const suffix = signature !== undefined
    ? checker.signatureToString(signature)
    : "()";
  return `${isStatic ? "static " : ""}${node.name.getText()}${suffix}`;
}

function isPublic(member: ts.NamedDeclaration): boolean {
  if (member.name !== undefined && ts.isPrivateIdentifier(member.name)) {
    return false;
  }
  if (!ts.canHaveModifiers(member)) return true;
  const modifiers = ts.getModifiers(member) ?? [];
  return !modifiers.some((modifier) =>
    modifier.kind === ts.SyntaxKind.PrivateKeyword
    || modifier.kind === ts.SyntaxKind.ProtectedKeyword,
  );
}

function memberName(member: ts.NamedDeclaration): string {
  return member.name !== undefined ? member.name.getText() : "<anonymous>";
}

function heritageContracts(
  node: ts.ClassDeclaration | ts.InterfaceDeclaration,
  sourceFile: ts.SourceFile,
): ContractRef[] {
  const contracts: ContractRef[] = [];
  for (const clause of node.heritageClauses ?? []) {
    const kind = clause.token === ts.SyntaxKind.ExtendsKeyword
      ? "extends"
      : "implements";
    for (const type of clause.types) {
      contracts.push({
        kind,
        name: type.expression.getText(sourceFile),
        filePath: null,
        memberNames: [],
      });
    }
  }
  return contracts;
}

function summarizeClassBehavior(
  node: ts.ClassDeclaration | ts.InterfaceDeclaration,
  checker: ts.TypeChecker,
  sourceFile: ts.SourceFile,
): string {
  const methods: string[] = [];
  const fields: string[] = [];

  for (const member of node.members) {
    if (ts.isMethodDeclaration(member) && isPublic(member)) {
      methods.push(methodSignature(member, checker));
    } else if (ts.isPropertyDeclaration(member)) {
      fields.push(
        `${memberName(member)}: ${member.type?.getText(sourceFile) ?? "unknown"}`,
      );
    }
  }

  const parts: string[] = [];
  if (methods.length > 0) parts.push(`methods ${methods.join(", ")}`);
  if (fields.length > 0) parts.push(`fields ${fields.join(", ")}`);
  return parts.length === 0 ? "<no public members>" : parts.join("; ");
}

function declarationSignature(
  node: ts.ClassDeclaration | ts.InterfaceDeclaration,
  sourceFile: ts.SourceFile,
): string {
  const kind = ts.isInterfaceDeclaration(node) ? "interface" : "class";
  const name = node.name?.text ?? "<anonymous>";
  const heritage = (node.heritageClauses ?? [])
    .map((clause) => `${clause.getText(sourceFile)}`)
    .join(", ");
  return heritage.length === 0
    ? `${kind} ${name}`
    : `${kind} ${name} ${heritage}`;
}

export function extractSymbols(projectRoot: string): CodeSymbol[] {
  const configPath = ts.findConfigFile(projectRoot, ts.sys.fileExists, "tsconfig.json");
  if (configPath === undefined) {
    throw new Error(`No tsconfig.json found under ${projectRoot}`);
  }
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    projectRoot,
  );
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const checker = program.getTypeChecker();
  const symbols: CodeSymbol[] = [];

  const push = (symbol: Omit<CodeSymbol, "contentHash">): void => {
    symbols.push({
      ...symbol,
      contentHash: hash(`${symbol.signature}\n${symbol.behavior}`),
    });
  };

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    if (!isInsideSrc(sourceFile.fileName, projectRoot)) continue;

    const filePath = relative(projectRoot, sourceFile.fileName).replaceAll("\\", "/");
    const scope = dirname(filePath);

    const visit = (node: ts.Node): void => {
      if (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) {
        if (node.name === undefined) return;

        const kind: SymbolKind = ts.isInterfaceDeclaration(node)
          ? "interface"
          : "class";
        const name = node.name.text;
        const contracts = heritageContracts(node, sourceFile);

        push({
          id: `${filePath}#${name}`,
          kind,
          ownerName: null,
          name,
          filePath,
          scope,
          signature: declarationSignature(node, sourceFile),
          behavior: summarizeClassBehavior(node, checker, sourceFile),
          isStatic: false,
          hints: [],
          contracts,
          contractResolved: contracts.length === 0,
        });

        for (const member of node.members) {
          if (!ts.isMethodDeclaration(member) || member.name === undefined) {
            continue;
          }
          const memberSignature = methodSignature(member, checker);
          const { behavior, hints } = summarizeMethodBody(member);
          const isStatic = ts.canHaveModifiers(member)
            && (ts.getModifiers(member) ?? []).some((modifier) =>
              modifier.kind === ts.SyntaxKind.StaticKeyword,
            );
          push({
            id: `${filePath}#${name}.${memberName(member)}`,
            kind: "method",
            ownerName: name,
            name: memberName(member),
            filePath,
            scope,
            signature: memberSignature,
            behavior,
            isStatic,
            hints: contracts.length > 0
              ? ["polymorphic", ...hints]
              : hints,
            contracts,
            contractResolved: contracts.length === 0,
          });
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
  }

  return symbols;
}
