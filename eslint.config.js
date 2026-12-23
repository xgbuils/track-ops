import eslint from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import {
  factoryReturnAssociatedType,
  noDirectFactoryManagedInstantiation,
  noFactoryMethodArgument,
  noFactoryInstantiationInNonFactory,
} from "./eslint-rules/factory-rules.js";
import { noAccessorIndirection } from "./eslint-rules/accessor-indirection.js";
import { allowedMethodAccess } from "./eslint-rules/method-access.js";

const factoryPlugin = {
  rules: {
    "return-associated-type": factoryReturnAssociatedType,
    "no-instantiation-in-non-factory": noFactoryInstantiationInNonFactory,
    "no-direct-factory-managed-instantiation":
      noDirectFactoryManagedInstantiation,
    "no-factory-method-argument": noFactoryMethodArgument,
  },
};

const methodAccessPlugin = {
  rules: {
    "allowed-method-access": allowedMethodAccess,
  },
};

const accessorIndirectionPlugin = {
  rules: {
    "no-accessor-indirection": noAccessorIndirection,
  },
};

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{js,mjs,ts}"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      factory: factoryPlugin,
      "method-access": methodAccessPlugin,
      "accessor-indirection": accessorIndirectionPlugin,
    },
    rules: {
      "max-classes-per-file": ["error", 1],
      "@typescript-eslint/consistent-type-imports": "error",
      "factory/return-associated-type": "error",
      "factory/no-instantiation-in-non-factory": "error",
      "factory/no-direct-factory-managed-instantiation": "error",
      "factory/no-factory-method-argument": "error",
      "accessor-indirection/no-accessor-indirection": "warn",
      "method-access/allowed-method-access": [
        "error",
        {
          Segment: {
            toPair: ["MonotonicPathCursor", "SegmentIntersection"],
          },
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ClassBody :matches(AssignmentExpression[left.type='MemberExpression'][left.object.type='ThisExpression'][left.property.type='Identifier'], UpdateExpression[argument.type='MemberExpression'][argument.object.type='ThisExpression'][argument.property.type='Identifier'])",
          message:
            "Assigning or mutating public properties on 'this' is not allowed. Use private fields with '#' (this.#prop).",
        },
        {
          selector:
            'ClassBody > MethodDefinition[kind="get"]:not([key.name="length"]):not([key.value="length"])',
          message:
            'Only the "length" getter is allowed in classes. Expose a method instead of a getter.',
        },
        {
          selector:
            ':matches(PropertyDefinition, MethodDefinition)[accessibility="private"]:not([kind="constructor"])',
          message:
            "Use native '#' private fields or methods instead of the 'private' keyword.",
        },
        {
          selector:
            'TSParameterProperty[accessibility="private"]',
          message:
            "Avoid 'private' constructor parameter properties; declare a '#' field and assign it in the constructor.",
        },
      ],
    },
  },
  {
    ignores: ["node_modules/**", "coverage/**"],
  },
);
