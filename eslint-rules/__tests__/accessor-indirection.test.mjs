import { RuleTester } from "eslint";
import parser from "@typescript-eslint/parser";
import { noAccessorIndirection } from "../accessor-indirection.js";

const ruleTester = new RuleTester({
  languageOptions: {
    parser,
    parserOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
    },
  },
});

ruleTester.run("no-accessor-indirection", noAccessorIndirection, {
  valid: [
    {
      code: `
        class V {
          #x = 1;
          read() {
            return this.#x;
          }
        }
      `,
    },
    {
      code: `
        class Base {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
        }
        class Child extends Base {
          opposite() {
            const { x } = this.toPrimitive();
            return -x;
          }
        }
      `,
    },
    {
      code: `
        function consume(point: { x: number }): number {
          return point.x;
        }
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            return consume(this.toPrimitive());
          }
        }
      `,
    },
    {
      code: `
        class V {
          #x = 1;
          computed() {
            return { x: this.#x + 1 };
          }
          read() {
            const point = this.computed();
            return point.x;
          }
        }
      `,
    },
  ],
  invalid: [
    {
      code: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            const point = this.toPrimitive();
            return point.x;
          }
        }
      `,
      errors: [{
        messageId: "readFieldsDirectly",
        suggestions: [{
          messageId: "suggestDirectField",
          output: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            const point = this.toPrimitive();
            return this.#x;
          }
        }
      `,
        }],
      }],
    },
    {
      code: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            const { x } = this.toPrimitive();
            return x;
          }
        }
      `,
      errors: [{
        messageId: "destructureDirectly",
        suggestions: [{
          messageId: "suggestDestructure",
          output: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            const x = this.#x;
            return x;
          }
        }
      `,
        }],
      }],
    },
    {
      code: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read(other: V) {
            const point = other.toPrimitive();
            return point.x;
          }
        }
      `,
      errors: [{
        messageId: "readFieldsDirectly",
        suggestions: [{
          messageId: "suggestDirectField",
          output: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read(other: V) {
            const point = other.toPrimitive();
            return other.#x;
          }
        }
      `,
        }],
      }],
    },
    {
      code: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            return this.toPrimitive().x;
          }
        }
      `,
      errors: [{
        messageId: "readFieldsDirectly",
        suggestions: [{
          messageId: "suggestDirectField",
          output: `
        class V {
          #x = 1;
          toPrimitive() {
            return { x: this.#x };
          }
          read() {
            return this.#x;
          }
        }
      `,
        }],
      }],
    },
  ],
});
