function associatedTypeName(className) {
  const base = className.replace(/Factory$/, "");
  const tokens = base.match(/[A-Z][a-z0-9]*/g);
  return tokens && tokens.length > 0 ? tokens[tokens.length - 1] : base;
}

function associatedTypeNames(className) {
  const base = className.replace(/Factory$/, "");
  const names = [];
  if (base !== "") {
    names.push(base);
  }

  const tokens = base.match(/[A-Z][a-z0-9]*/g);
  if (tokens !== null && tokens.length > 0) {
    const last = tokens[tokens.length - 1];
    if (!names.includes(last)) {
      names.push(last);
    }
  }

  if (names.length === 0) {
    names.push(base);
  }
  return names;
}

function typeReferenceName(node) {
  if (node.type === "TSTypeReference" && node.typeName?.type === "Identifier") {
    return node.typeName.name;
  }
  return null;
}

export const factoryReturnAssociatedType = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Factory methods must return the type associated with the factory name.",
    },
    messages: {
      notCreateMethod:
        "Factory methods must be named 'create' or start with 'create'. Rename '{{name}}'.",
      missingReturnType:
        "Factory method '{{name}}' must declare an explicit return type of {{expected}}.",
      wrongReturnType:
        "Factory method '{{name}}' must return {{expected}}, not '{{actual}}'.",
    },
    schema: [],
  },
  create(context) {
    function checkClass(node) {
      const className = node.id?.name;
      if (!className?.endsWith("Factory")) return;

      const allowedTypeNames = associatedTypeNames(className);
      const expected = allowedTypeNames
        .map((name) => `'${name}'`)
        .join(" or ");
      for (const member of node.body.body) {
        if (member.type !== "MethodDefinition" || member.kind !== "method") {
          continue;
        }

        const name = member.key.name ?? member.key.value;
        if (!name.startsWith("create")) {
          context.report({
            node: member,
            messageId: "notCreateMethod",
            data: { name },
          });
          continue;
        }

        const returnNode = member.value?.returnType?.typeAnnotation;
        if (!returnNode) {
          context.report({
            node: member,
            messageId: "missingReturnType",
            data: { name, expected },
          });
          continue;
        }

        const actual = typeReferenceName(returnNode)
          ?? context.sourceCode.getText(returnNode);
        if (!allowedTypeNames.includes(actual)) {
          context.report({
            node: member,
            messageId: "wrongReturnType",
            data: { name, expected, actual },
          });
        }
      }
    }

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
    };
  },
};

export const noFactoryInstantiationInNonFactory = {
  meta: {
    type: "problem",
    docs: {
      description: "Only Factory classes may instantiate Factory classes.",
    },
    messages: {
      factoryInstantiation:
        "Only Factory classes may call 'new {{name}}'. Inject the factory through the constructor instead.",
    },
    schema: [],
  },
  create(context) {
    const classStack = [];

    return {
      ClassDeclaration(node) {
        classStack.push(node.id?.name ?? "");
      },
      "ClassDeclaration:exit"() {
        classStack.pop();
      },
      ClassExpression(node) {
        classStack.push(node.id?.name ?? "");
      },
      "ClassExpression:exit"() {
        classStack.pop();
      },
      NewExpression(node) {
        if (node.callee.type !== "Identifier") return;

        const factoryName = node.callee.name;
        if (!factoryName.endsWith("Factory")) return;

        const enclosingClass = classStack[classStack.length - 1];
        if (
          enclosingClass === undefined
          || enclosingClass.endsWith("Factory")
        ) {
          return;
        }

        context.report({
          node,
          messageId: "factoryInstantiation",
          data: { name: factoryName },
        });
      },
    };
  },
};

export const noDirectFactoryManagedInstantiation = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Factory-managed types may only be instantiated by themselves or by their associated factory.",
    },
    messages: {
      directInstantiation:
        "{{typeName}} may only be instantiated by itself or by its associated factory, not by {{enclosing}}. Use {{factory}}.create(...) instead.",
    },
    schema: [],
  },
  create(context) {
    const factoryManagedTypes = new Set(["Segment", "Coordinate", "Area"]);
    const classStack = [];
    const filename = context.filename ?? context.getFilename?.() ?? "";

    function isAssociatedFactory(className, typeName) {
      return className.endsWith("Factory")
        && associatedTypeName(className) === typeName;
    }

    function isTestFile(file) {
      const normalized = file.replace(/\\/g, "/");
      return normalized.includes(".test.ts")
        || normalized.includes("/__tests__/");
    }

    function isOwnTestFile(file, typeName) {
      if (!isTestFile(file)) return false;

      const normalized = file.replace(/\\/g, "/");
      const base = normalized.slice(normalized.lastIndexOf("/") + 1);
      const baseWithoutExtension = base.replace(/\.test\.ts$/, "");
      return baseWithoutExtension === typeName
        || baseWithoutExtension.startsWith(`${typeName}.`);
    }

    return {
      ClassDeclaration(node) {
        classStack.push(node.id?.name ?? "");
      },
      "ClassDeclaration:exit"() {
        classStack.pop();
      },
      ClassExpression(node) {
        classStack.push(node.id?.name ?? "");
      },
      "ClassExpression:exit"() {
        classStack.pop();
      },
      NewExpression(node) {
        if (node.callee.type !== "Identifier") return;

        const typeName = node.callee.name;
        if (!factoryManagedTypes.has(typeName)) return;

        if (isOwnTestFile(filename, typeName)) return;

        const enclosingClass = classStack[classStack.length - 1];
        if (!isTestFile(filename) && enclosingClass === undefined) return;

        if (
          enclosingClass === typeName
          || isAssociatedFactory(enclosingClass, typeName)
        ) {
          return;
        }

        context.report({
          node,
          messageId: "directInstantiation",
          data: {
            typeName,
            enclosing: enclosingClass,
            factory: `${typeName}Factory`,
          },
        });
      },
    };
  },
};

export const noFactoryMethodArgument = {
  meta: {
    type: "problem",
    docs: {
      description: "Method arguments must not be Factory types.",
    },
    messages: {
      factoryArgument:
        "Method argument '{{name}}' must not be of type '{{typeName}}'. Pass it through the constructor instead.",
    },
    schema: [],
  },
  create(context) {
    return {
      MethodDefinition(node) {
        if (node.kind === "constructor") return;

        for (const param of node.value.params) {
          const typeNode = param.typeAnnotation?.typeAnnotation;
          if (
            typeNode?.type === "TSTypeReference"
            && typeNode.typeName?.type === "Identifier"
            && typeNode.typeName.name.endsWith("Factory")
          ) {
            context.report({
              node: param,
              messageId: "factoryArgument",
              data: {
                name: param.name ?? "argument",
                typeName: typeNode.typeName.name,
              },
            });
          }
        }
      },
    };
  },
};
