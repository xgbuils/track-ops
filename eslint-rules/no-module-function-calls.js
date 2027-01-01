function findVariable(scope, name) {
  let current = scope;
  while (current !== null && current !== undefined) {
    const variable = current.set.get(name);
    if (variable !== undefined) return variable;
    current = current.upper;
  }
  return null;
}

function isInsideClass(node) {
  let current = node.parent;
  while (current !== null && current !== undefined) {
    if (current.type === "ClassBody") return true;
    current = current.parent;
  }
  return false;
}

export const noModuleFunctionCalls = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow calling module-level functions from inside classes.",
    },
    messages: {
      moduleFunctionCall:
        "Module-level function '{{name}}' must not be called from a class. Move it into the class or a collaborator.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (node.callee.type !== "Identifier") return;
        if (!isInsideClass(node)) return;

        const scope = context.sourceCode.getScope(node);
        const variable = findVariable(scope, node.callee.name);
        if (variable === null) return;
        if (
          variable.scope.type !== "module"
          && variable.scope.type !== "global"
        ) {
          return;
        }
        if (!variable.defs.some((def) => def.type === "FunctionName")) {
          return;
        }

        context.report({
          node,
          messageId: "moduleFunctionCall",
          data: { name: node.callee.name },
        });
      },
    };
  },
};
