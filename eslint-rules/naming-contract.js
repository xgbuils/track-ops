const ITERATOR_PROTOCOL_METHODS = new Set(["next", "return", "throw"]);
const DATA_ACCESSOR_NAMES = new Set([
  "get",
  "first",
  "last",
  "slice",
  "prepend",
  "append",
  "at",
  "has",
]);
const SINGLE_METHOD_EXEMPT_SUFFIXES = ["Iterator", "Iterable", "Factory", "Builder"];

function isTestFile(context) {
  const file = context.filename ?? context.getFilename?.() ?? "";
  return file.includes(".test.ts") || file.includes("/__tests__/");
}

function methodName(node) {
  const key = node.key;
  if (key.type === "Identifier") return key.name;
  if (key.type === "PrivateIdentifier") return `#${key.name}`;
  if (key.type === "Literal") return String(key.value);
  if (key.type === "MemberExpression") {
    if (
      key.object?.type === "Identifier"
      && key.object.name === "Symbol"
      && key.property?.name === "iterator"
    ) {
      return "Symbol.iterator";
    }
  }
  return null;
}

function isPublicMethod(node) {
  return node.type === "MethodDefinition"
    && node.kind === "method"
    && !node.static
    && node.accessibility !== "private"
    && node.accessibility !== "protected"
    && node.key?.type !== "PrivateIdentifier";
}

function publicMethods(classNode) {
  const methods = [];
  for (const member of classNode.body.body) {
    if (!isPublicMethod(member)) continue;
    const name = methodName(member);
    if (name === null) continue;
    methods.push({ node: member, name });
  }
  return methods;
}

function contains(node, predicate) {
  if (node == null) return false;
  if (predicate(node)) return true;
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) {
        if (item !== null && typeof item === "object" && item.type !== undefined) {
          if (contains(item, predicate)) return true;
        }
      }
    } else if (child !== null && typeof child === "object" && child.type !== undefined) {
      if (contains(child, predicate)) return true;
    }
  }
  return false;
}

function isThisField(node) {
  return node?.type === "MemberExpression"
    && node.object?.type === "ThisExpression"
    && (
      node.property?.type === "PrivateIdentifier"
      || node.property?.type === "Identifier"
    );
}

function writesOwnState(body) {
  return contains(body, (node) =>
    node.type === "AssignmentExpression"
      && isThisField(node.left)
    || node.type === "UpdateExpression"
      && isThisField(node.argument),
  );
}

function isNullableOrCollection(text) {
  return /\bnull\b|\bundefined\b/.test(text)
    || text.trimEnd().endsWith("[]")
    || /^(Array|ReadonlyArray|List|Iterable|Set|Map|Optional)<.*>$/.test(text.trim());
}

export const builderContract = {
  meta: {
    type: "problem",
    docs: { description: "Builder classes must expose a public build() method." },
    messages: {
      missingBuild: "Builder class '{{name}}' must expose a public build() method.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      ClassDeclaration(node) {
        if (node.id?.name == null || !node.id.name.endsWith("Builder")) return;
        if (!publicMethods(node).some((method) => method.name === "build")) {
          context.report({
            node: node.id,
            messageId: "missingBuild",
            data: { name: node.id.name },
          });
        }
      },
    };
  },
};

export const iteratorContract = {
  meta: {
    type: "problem",
    docs: { description: "Iterator classes must only expose the iterator protocol." },
    messages: {
      missingNext: "Iterator class '{{name}}' must expose a public next() method.",
      forbiddenMethod: "Iterator method '{{method}}' is not part of the iterator protocol.",
      iterableMixedIn: "Iterator classes must not expose [Symbol.iterator]; move it to a separate *Iterable class.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      ClassDeclaration(node) {
        if (node.id?.name == null || !node.id.name.endsWith("Iterator")) return;
        const methods = publicMethods(node);
        if (!methods.some((method) => method.name === "next")) {
          context.report({ node: node.id, messageId: "missingNext", data: { name: node.id.name } });
        }
        for (const method of methods) {
          if (method.name === "Symbol.iterator") {
            context.report({ node: method.node, messageId: "iterableMixedIn" });
          } else if (!ITERATOR_PROTOCOL_METHODS.has(method.name)) {
            context.report({
              node: method.node,
              messageId: "forbiddenMethod",
              data: { method: method.name },
            });
          }
        }
      },
    };
  },
};

export const iterableContract = {
  meta: {
    type: "problem",
    docs: { description: "Iterable classes must expose [Symbol.iterator]." },
    messages: {
      missingIterator: "Iterable class '{{name}}' must expose a public [Symbol.iterator]() method.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      ClassDeclaration(node) {
        if (node.id?.name == null || !node.id.name.endsWith("Iterable")) return;
        if (!publicMethods(node).some((method) => method.name === "Symbol.iterator")) {
          context.report({
            node: node.id,
            messageId: "missingIterator",
            data: { name: node.id.name },
          });
        }
      },
    };
  },
};

export const queryPurity = {
  meta: {
    type: "problem",
    docs: { description: "Query methods must not write own state." },
    messages: {
      queryWrites: "Query method '{{name}}' must not write to its own fields.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      MethodDefinition(node) {
        if (!isPublicMethod(node)) return;
        const name = methodName(node);
        if (name === null || !/^(get|find|search|is|has|can|peek|lookup)/.test(name)) return;
        if (writesOwnState(node.value.body)) {
          context.report({ node: node.key, messageId: "queryWrites", data: { name } });
        }
      },
    };
  },
};

export const predicateReturnsBoolean = {
  meta: {
    type: "problem",
    docs: { description: "Boolean predicates must return boolean." },
    messages: {
      notBoolean: "Predicate method '{{name}}' must return boolean, not '{{type}}'.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      MethodDefinition(node) {
        if (!isPublicMethod(node)) return;
        const name = methodName(node);
        if (name === null || !/^(is|has|can|should)/.test(name)) return;
        const typeNode = node.value.returnType?.typeAnnotation;
        if (typeNode == null) return;
        const typeText = context.sourceCode.getText(typeNode);
        if (typeText !== "boolean") {
          context.report({
            node: node.value.returnType,
            messageId: "notBoolean",
            data: { name, type: typeText },
          });
        }
      },
    };
  },
};

export const searchReturnsNullable = {
  meta: {
    type: "problem",
    docs: { description: "search* methods must return a nullable or collection type." },
    messages: {
      notNullable: "search method '{{name}}' must return a nullable or collection type, not '{{type}}'.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      MethodDefinition(node) {
        if (!isPublicMethod(node)) return;
        const name = methodName(node);
        if (name === null || !/^search/.test(name)) return;
        const typeNode = node.value.returnType?.typeAnnotation;
        if (typeNode == null) return;
        const typeText = context.sourceCode.getText(typeNode);
        if (!isNullableOrCollection(typeText)) {
          context.report({
            node: node.value.returnType,
            messageId: "notNullable",
            data: { name, type: typeText },
          });
        }
      },
    };
  },
};

export const createBuildNotVoid = {
  meta: {
    type: "problem",
    docs: { description: "create*/build methods must return a value." },
    messages: {
      voidReturn: "Method '{{name}}' must not return void.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      MethodDefinition(node) {
        if (!isPublicMethod(node)) return;
        const name = methodName(node);
        if (name === null || (name !== "build" && !name.startsWith("create"))) return;
        const typeNode = node.value.returnType?.typeAnnotation;
        if (typeNode == null) return;
        const typeText = context.sourceCode.getText(typeNode);
        if (typeText === "void" || typeText === "Promise<void>") {
          context.report({
            node: node.value.returnType,
            messageId: "voidReturn",
            data: { name },
          });
        }
      },
    };
  },
};

export const getNoConstruction = {
  meta: {
    type: "problem",
    docs: { description: "get* methods must not construct new objects." },
    messages: {
      constructs: "get method '{{name}}' must not construct new objects.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      MethodDefinition(node) {
        if (!isPublicMethod(node)) return;
        const name = methodName(node);
        if (name === null || !/^get/.test(name)) return;
        if (contains(node.value.body, (child) => child.type === "NewExpression")) {
          context.report({ node: node.key, messageId: "constructs", data: { name } });
        }
      },
    };
  },
};

export const singleMethodContract = {
  meta: {
    type: "problem",
    docs: {
      description: "Single-method classes must use execute/test/resolve.",
    },
    messages: {
      wrongName:
        "Class '{{class}}' has a single public method '{{method}}'. Its return type is '{{type}}', so the method must be named '{{expected}}'. Rename '{{method}}' to '{{expected}}' and update its callers and tests.",
      renameSuggestion: "Rename '{{method}}' to '{{expected}}'.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};
    return {
      ClassDeclaration(node) {
        const className = node.id?.name;
        if (className == null) return;
        if (
          SINGLE_METHOD_EXEMPT_SUFFIXES.some((suffix) =>
            className.endsWith(suffix),
          )
        ) {
          return;
        }

        const methods = publicMethods(node);
        if (methods.length !== 1) return;
        const method = methods[0];
        if (DATA_ACCESSOR_NAMES.has(method.name)) return;

        const typeNode = method.node.value.returnType?.typeAnnotation;
        if (typeNode == null) return;
        const typeText = context.sourceCode.getText(typeNode);
        const expected = typeText === "void" || typeText === "Promise<void>"
          ? "execute"
          : typeText === "boolean" || typeText === "Promise<boolean>"
            ? "test"
            : "resolve";

        if (method.name !== expected) {
          context.report({
            node: method.node.key,
            messageId: "wrongName",
            data: {
              class: className,
              method: method.name,
              expected,
              type: typeText,
            },
            suggest: [
              {
                messageId: "renameSuggestion",
                data: { method: method.name, expected },
                fix(fixer) {
                  return fixer.replaceText(method.node.key, expected);
                },
              },
            ],
          });
        }
      },
    };
  },
};
