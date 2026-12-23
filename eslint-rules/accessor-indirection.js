const BRANCH_OPERATORS = new Set(["&&", "||", "??"]);

function forEachAstChild(node, callback) {
  for (const [key, value] of Object.entries(node)) {
    if (
      key === "parent"
      || key === "tokens"
      || key === "comments"
      || key === "loc"
      || key === "range"
    ) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const child of value) {
        if (
          child !== null
          && typeof child === "object"
          && typeof child.type === "string"
        ) {
          callback(child);
        }
      }
      continue;
    }

    if (
      value !== null
      && typeof value === "object"
      && typeof value.type === "string"
    ) {
      callback(value);
    }
  }
}

function walkSkippingNestedFunctions(node, visit) {
  visit(node);
  forEachAstChild(node, (child) => {
    if (
      child.type === "FunctionExpression"
      || child.type === "ArrowFunctionExpression"
    ) {
      return;
    }
    walkSkippingNestedFunctions(child, visit);
  });
}

function isThisPrivateField(node) {
  return (
    node.type === "MemberExpression"
    && !node.computed
    && node.object.type === "ThisExpression"
    && node.property.type === "PrivateIdentifier"
  );
}

function isOwnFieldLiteral(node) {
  if (node.type !== "ObjectExpression") return false;
  if (node.properties.length === 0) return false;
  return node.properties.every((property) =>
    property.type === "Property"
    && !property.computed
    && isThisPrivateField(property.value),
  );
}

function returnsFieldLiteral(method) {
  const returns = [];
  walkSkippingNestedFunctions(method.value.body, (node) => {
    if (node.type === "ReturnStatement") returns.push(node);
  });
  if (returns.length === 0) return false;
  return returns.every((statement) =>
    statement.argument !== null && isOwnFieldLiteral(statement.argument),
  );
}

function hasBranches(method) {
  let branches = 0;
  walkSkippingNestedFunctions(method.value.body, (node) => {
    if (
      node.type === "IfStatement"
      || node.type === "ConditionalExpression"
      || node.type === "SwitchStatement"
    ) {
      branches++;
    } else if (
      node.type === "LogicalExpression"
      && BRANCH_OPERATORS.has(node.operator)
    ) {
      branches++;
    }
  });
  return branches > 0;
}

function isPureAccessor(method) {
  return (
    method.type === "MethodDefinition"
    && method.kind === "method"
    && method.static !== true
    && method.key.type === "Identifier"
    && method.value.type === "FunctionExpression"
    && method.value.params.length === 0
    && !hasBranches(method)
    && returnsFieldLiteral(method)
  );
}

function propertyToFieldMap(method) {
  const mapping = new Map();
  let found = false;
  walkSkippingNestedFunctions(method.value.body, (node) => {
    if (found) return;
    if (
      node.type !== "ReturnStatement"
      || node.argument === null
      || !isOwnFieldLiteral(node.argument)
    ) {
      return;
    }

    for (const property of node.argument.properties) {
      const key = property.key.type === "Identifier"
        ? property.key.name
        : property.key.value;
      mapping.set(key, property.value.property.name);
    }
    found = true;
  });
  return mapping;
}

function sameClassParameterNames(fn, className) {
  const names = new Set();
  if (className === null) return names;
  for (const param of fn.params) {
    if (param.type !== "Identifier") continue;
    const type = param.typeAnnotation?.typeAnnotation;
    if (
      type?.type === "TSTypeReference"
      && type.typeName?.type === "Identifier"
      && type.typeName.name === className
    ) {
      names.add(param.name);
    }
  }
  return names;
}

function accessorCallInfo(node, classContext, scopeContext) {
  if (node === null || node.type !== "CallExpression") return null;
  const callee = node.callee;
  if (callee.type !== "MemberExpression" || callee.computed) return null;
  if (callee.property.type !== "Identifier") return null;

  const mapping = classContext.accessors.get(callee.property.name);
  if (mapping === undefined) return null;

  const receiver = callee.object;
  if (receiver.type === "ThisExpression") {
    return { accessor: callee.property.name, receiver: "this", mapping };
  }
  if (
    receiver.type === "Identifier"
    && scopeContext.sameClassParams.has(receiver.name)
  ) {
    return {
      accessor: callee.property.name,
      receiver: receiver.name,
      mapping,
    };
  }
  return null;
}

function buildClassContext(node) {
  const className = node.id?.name ?? null;
  const accessors = new Map();
  if (className !== null) {
    for (const member of node.body.body) {
      if (isPureAccessor(member)) {
        accessors.set(member.key.name, propertyToFieldMap(member));
      }
    }
  }
  return { className, accessors };
}

function buildScopeContext(fn, className) {
  return {
    bindings: new Map(),
    sameClassParams: sameClassParameterNames(fn, className),
  };
}

function reportRead(context, node, info, field) {
  const expression = context.sourceCode.getText(node);
  const replacement = `${info.receiver}.#${field}`;
  context.report({
    node,
    messageId: "readFieldsDirectly",
    data: { expression, replacement, accessor: info.accessor },
    suggest: [{
      messageId: "suggestDirectField",
      data: { expression, replacement },
      fix(fixer) {
        return fixer.replaceText(node, replacement);
      },
    }],
  });
}

function reportDestructuring(context, declarator, info) {
  const properties = declarator.id.properties;
  const names = [];
  for (const property of properties) {
    if (
      property.type !== "Property"
      || !property.shorthand
      || property.key.type !== "Identifier"
      || !info.mapping.has(property.key.name)
    ) {
      context.report({
        node: declarator,
        messageId: "destructureDirectly",
        data: { receiver: info.receiver, accessor: info.accessor },
      });
      return;
    }
    names.push(property.key.name);
  }

  const declaration = declarator.parent;
  const hasSingleDeclarator = declaration?.type === "VariableDeclaration"
    && declaration.declarations.length === 1;

  context.report({
    node: declarator,
    messageId: "destructureDirectly",
    data: { receiver: info.receiver, accessor: info.accessor },
    ...(hasSingleDeclarator
      ? {
        suggest: [{
          messageId: "suggestDestructure",
          fix(fixer) {
            const replacement = names
              .map((name) =>
                `const ${name} = ${info.receiver}.#${info.mapping.get(name)};`,
              )
              .join(" ");
            return fixer.replaceText(declaration, replacement);
          },
        }],
      }
      : {}),
  });
}

export const noAccessorIndirection = {
  meta: {
    type: "suggestion",
    hasSuggestions: true,
    docs: {
      description:
        "Avoid reading own state through a public field accessor; read the private fields directly.",
    },
    messages: {
      readFieldsDirectly:
        "Read '{{replacement}}' directly instead of '{{expression}}' (the '{{accessor}}' accessor returns own fields).",
      suggestDirectField:
        "Replace '{{expression}}' with '{{replacement}}'.",
      destructureDirectly:
        "Read the private fields directly instead of destructuring '{{receiver}}.{{accessor}}()'.",
      suggestDestructure:
        "Replace the destructuring with direct private-field reads.",
    },
    schema: [],
  },
  create(context) {
    const classStack = [];
    const scopeStack = [
      { bindings: new Map(), sameClassParams: new Set() },
    ];

    const topClass = () => classStack[classStack.length - 1] ?? null;
    const topScope = () => scopeStack[scopeStack.length - 1];

    return {
      ClassDeclaration(node) {
        classStack.push(buildClassContext(node));
      },
      "ClassDeclaration:exit"() {
        classStack.pop();
      },
      ClassExpression(node) {
        classStack.push(buildClassContext(node));
      },
      "ClassExpression:exit"() {
        classStack.pop();
      },
      FunctionExpression(node) {
        scopeStack.push(buildScopeContext(node, topClass()?.className ?? null));
      },
      "FunctionExpression:exit"() {
        scopeStack.pop();
      },
      ArrowFunctionExpression(node) {
        scopeStack.push(buildScopeContext(node, topClass()?.className ?? null));
      },
      "ArrowFunctionExpression:exit"() {
        scopeStack.pop();
      },
      VariableDeclarator(node) {
        const classContext = topClass();
        if (classContext === null || classContext.className === null) return;

        const info = accessorCallInfo(node.init, classContext, topScope());
        if (info === null) return;

        if (node.id.type === "Identifier") {
          topScope().bindings.set(node.id.name, info);
        } else if (node.id.type === "ObjectPattern") {
          reportDestructuring(context, node, info);
        }
      },
      MemberExpression(node) {
        const classContext = topClass();
        if (classContext === null || classContext.className === null) return;
        const scope = topScope();

        if (node.object.type === "CallExpression") {
          const info = accessorCallInfo(node.object, classContext, scope);
          if (info === null || node.computed) return;
          if (node.property.type !== "Identifier") return;
          const field = info.mapping.get(node.property.name);
          if (field === undefined) return;
          reportRead(context, node, info, field);
          return;
        }

        if (node.object.type !== "Identifier" || node.computed) return;
        const binding = scope.bindings.get(node.object.name);
        if (binding === undefined) return;
        if (node.property.type !== "Identifier") return;
        const field = binding.mapping.get(node.property.name);
        if (field === undefined) return;

        const isCallee = node.parent?.type === "CallExpression"
          && node.parent.callee === node;
        if (!isCallee) {
          reportRead(context, node, binding, field);
        }
      },
    };
  },
};
