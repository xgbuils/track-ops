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
import { noModuleFunctionCalls } from "./eslint-rules/no-module-function-calls.js";
import { noFunctionExports } from "./eslint-rules/no-function-exports.js";
import {
  builderContract,
  createBuildNotVoid,
  getNoConstruction,
  iterableContract,
  iteratorContract,
  predicateReturnsBoolean,
  queryPurity,
  searchReturnsNullable,
  singleMethodContract,
} from "./eslint-rules/naming-contract.js";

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

const namingContractPlugin = {
  rules: {
    "builder-contract": builderContract,
    "iterator-contract": iteratorContract,
    "iterable-contract": iterableContract,
    "query-purity": queryPurity,
    "predicate-returns-boolean": predicateReturnsBoolean,
    "search-returns-nullable": searchReturnsNullable,
    "single-method-contract": singleMethodContract,
    "create-build-not-void": createBuildNotVoid,
    "get-no-construction": getNoConstruction,
  },
};

const moduleFunctionPlugin = {
  rules: {
    "no-module-function-calls": noModuleFunctionCalls,
  },
};

const moduleShapePlugin = {
  rules: {
    "no-function-exports": noFunctionExports,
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
      "naming-contract": namingContractPlugin,
    },
    rules: {
      "max-classes-per-file": ["error", 1],
      "@typescript-eslint/consistent-type-imports": "error",
      "factory/return-associated-type": "error",
      "factory/no-instantiation-in-non-factory": "error",
      "factory/no-direct-factory-managed-instantiation": "error",
      "factory/no-factory-method-argument": "error",
      "accessor-indirection/no-accessor-indirection": "warn",
      "naming-contract/builder-contract": "error",
      "naming-contract/iterator-contract": "error",
      "naming-contract/iterable-contract": "error",
      "naming-contract/query-purity": "error",
      "naming-contract/predicate-returns-boolean": "error",
      "naming-contract/search-returns-nullable": "error",
      "naming-contract/single-method-contract": "error",
      "naming-contract/create-build-not-void": "error",
      "naming-contract/get-no-construction": "error",
      "method-access/allowed-method-access": [
        "error",
        {
          Segment: {
            toPair: [
              "MonotonicPathCursor",
              "SegmentIntersection",
              "SegmentSharedArc",
            ],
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
    files: ["src/**/*.ts"],
    plugins: {
      "module-function": moduleFunctionPlugin,
      "module-shape": moduleShapePlugin,
    },
    rules: {
      "module-function/no-module-function-calls": "error",
      "module-shape/no-function-exports": "error",
    },
  },
  {
    ignores: ["node_modules/**", "coverage/**"],
  },
);
