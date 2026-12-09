import eslint from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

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
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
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
          message: 'Only the "length" getter is allowed in classes.',
        },
        {
          selector:
            ':matches(ClassDeclaration, ClassExpression)[id.name=/Factory$/] > ClassBody > MethodDefinition[kind="method"]:not([key.name=/^create/]):not([key.value=/^create/])',
          message:
            'Factory classes may only define methods named "create" or beginning with "create".',
        },
      ],
    },
  },
  {
    ignores: ["node_modules/**", "coverage/**"],
  },
);
