import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractSymbols } from "./extractor.ts";

const projectRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const scope = process.argv[2];

const symbols = extractSymbols(projectRoot).filter((symbol) =>
  scope === undefined || symbol.scope === scope,
);

for (const symbol of symbols) {
  const staticLabel = symbol.isStatic ? " [static]" : "";
  process.stdout.write(
    `${symbol.kind} ${symbol.name}${staticLabel} (${symbol.filePath})\n`,
  );
  process.stdout.write(`  signature: ${symbol.signature}\n`);
  process.stdout.write("  behavior:\n");
  for (const line of symbol.behavior.split("\n")) {
    process.stdout.write(`    ${line}\n`);
  }
  if (symbol.hints.length > 0) {
    process.stdout.write(`  hints:     ${symbol.hints.join(", ")}\n`);
  }
}
