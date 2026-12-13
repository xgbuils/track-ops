import { ESLintUtils } from "@typescript-eslint/utils";

function enclosingClassName(node) {
  let current = node.parent;
  while (current !== undefined) {
    if (
      current.type === "ClassDeclaration"
      || current.type === "ClassExpression"
    ) {
      return current.id?.name ?? null;
    }
    current = current.parent;
  }
  return null;
}

function typeNames(type) {
  if (type.isUnion() || type.isIntersection()) {
    return type.types.flatMap(typeNames);
  }

  const name = type.getSymbol()?.getName();
  return name === undefined ? [] : [name];
}

function typeNamesForNode(services, node) {
  const tsNode = services.esTreeNodeToTSNodeMap.get(node);
  if (tsNode === undefined) return [];

  const checker = services.program.getTypeChecker();
  const type = checker.getTypeAtLocation(tsNode);
  return typeNames(type);
}

export const allowedMethodAccess = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Restricts which classes may call certain public methods of another class.",
    },
    schema: [{
      type: "object",
      additionalProperties: {
        type: "object",
        additionalProperties: {
          type: "array",
          items: { type: "string" },
          uniqueItems: true,
        },
      },
    }],
    messages: {
      forbiddenMethodAccess:
        "Method '{{target}}.{{method}}' may only be called by: {{allowed}}. Move this call into one of those classes.",
    },
  },
  create(context) {
    const restrictions = context.options[0] ?? {};
    const services = ESLintUtils.getParserServices(context);
    if (services.program === undefined) {
      throw new Error(
        "method-access/allowed-method-access requires type information. "
          + "Enable parserOptions.projectService in the ESLint config.",
      );
    }

    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== "MemberExpression" || callee.computed) {
          return;
        }

        const method = callee.property;
        if (method.type !== "Identifier") {
          return;
        }

        const targets = typeNamesForNode(services, callee.object);
        for (const target of targets) {
          const methods = restrictions[target];
          if (methods === undefined) continue;

          const allowedClients = methods[method.name];
          if (!Array.isArray(allowedClients)) continue;

          const client = enclosingClassName(node);
          if (client === target || allowedClients.includes(client)) {
            continue;
          }

          context.report({
            node: method,
            messageId: "forbiddenMethodAccess",
            data: {
              target,
              method: method.name,
              allowed: allowedClients.join(", "),
            },
          });
        }
      },
    };
  },
};
