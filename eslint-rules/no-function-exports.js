function isTestFile(context) {
  const filename = context.filename ?? context.getFilename?.() ?? "";
  return filename.includes(".test.ts") || filename.includes("/__tests__/");
}

function isFunctionExpression(node) {
  return node?.type === "ArrowFunctionExpression"
    || node?.type === "FunctionExpression";
}

export const noFunctionExports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Production modules must export classes, not top-level functions.",
    },
    messages: {
      functionExport:
        "Production modules must not export functions. Export a class instead.",
    },
    schema: [],
  },
  create(context) {
    if (isTestFile(context)) return {};

    const report = (node) => {
      context.report({ node, messageId: "functionExport" });
    };

    return {
      ExportNamedDeclaration(node) {
        if (node.declaration?.type === "FunctionDeclaration") {
          report(node);
          return;
        }
        if (node.declaration?.type === "VariableDeclaration") {
          for (const declarator of node.declaration.declarations) {
            if (isFunctionExpression(declarator.init)) {
              report(declarator);
            }
          }
        }
      },
      ExportDefaultDeclaration(node) {
        if (
          node.declaration?.type === "FunctionDeclaration"
          || isFunctionExpression(node.declaration)
        ) {
          report(node);
        }
      },
    };
  },
};
