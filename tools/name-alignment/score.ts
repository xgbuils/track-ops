import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractSymbols } from "./extractor.ts";
import { createEmbedder, createMockEmbedder } from "./embedder.ts";
import { scoreSymbols } from "./scorer.ts";

const projectRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const topArg = process.argv.find((argument) => argument.startsWith("--top="));
const top = topArg === undefined ? 5 : Number(topArg.slice("--top=".length));
const modelArg = process.argv.find((argument) => argument.startsWith("--model="));
const model = modelArg === undefined
  ? "Xenova/all-MiniLM-L6-v2"
  : modelArg.slice("--model=".length);
const useMock = process.argv.includes("--mock");
const showHelp = process.argv.includes("--help") || process.argv.includes("-h");

function printHelp(): void {
  process.stdout.write([
    "Usage: node tools/name-alignment/score.ts [options]",
    "",
    "Scores how well each method name matches its behavior (embedding",
    "cosine + rival comparison within the same scope). Prints the top-K",
    "most suspicious symbols.",
    "",
    "Options:",
    "  --top=<n>        Number of results to show. Default: 5.",
    "  --model=<name>   Embedding model. Default: Xenova/all-MiniLM-L6-v2.",
    "  --mock           Use a deterministic local embedder (no download).",
    "  -h, --help       Show this help and exit.",
    "",
  ].join("\n"));
}

async function main(): Promise<void> {
  const symbols = extractSymbols(projectRoot);
  const embedder = useMock ? createMockEmbedder() : createEmbedder(model);
  const results = await scoreSymbols(symbols, embedder);

  const symbolsById = new Map(symbols.map((symbol) => [symbol.id, symbol]));

  for (let index = 0; index < Math.min(top, results.length); index++) {
    const result = results[index];
    const symbol = symbolsById.get(result.symbolId);
    if (symbol === undefined) continue;

    const label = symbol.kind === "method"
      ? `${symbol.ownerName}.${symbol.name}`
      : symbol.name;
    const rival = result.bestRival === null
      ? undefined
      : symbolsById.get(result.bestRival.symbolId);
    const rivalLabel = rival === undefined
      ? "-"
      : rival.kind === "method"
        ? `${rival.ownerName}.${rival.name}`
        : rival.name;
    const behaviorPreview = symbol.behavior.length > 160
      ? `${symbol.behavior.slice(0, 160)}...`
      : symbol.behavior;

    process.stdout.write(
      `#${index + 1} ${label} (${symbol.kind}) — ${symbol.filePath}\n`
      + `  behavior:   ${behaviorPreview.replaceAll("\n", " ")}\n`
      + `  alignment:  ${result.alignmentScore.toFixed(3)}  (0 = no match, 1 = perfect)\n`
      + `  best rival: ${rivalLabel}${result.bestRival !== null ? ` (${result.bestRival.score.toFixed(3)})` : ""}\n`
      + `  suspicion:  ${result.suspicion.toFixed(3)}  (higher = more likely misnamed)\n`
      + `  z-score:    ${result.scopeZScore === null ? "-" : result.scopeZScore.toFixed(2)}\n\n`,
    );
  }
}

const isMain = process.argv[1] !== undefined
  && import.meta.url === `file://${process.argv[1]}`;

if (isMain && showHelp) {
  printHelp();
} else if (isMain) {
  await main();
}
