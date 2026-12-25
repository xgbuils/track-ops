import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const srcRoot = join(projectRoot, "src");
const modelArg = process.argv.find((argument) =>
  argument.startsWith("--model="),
);
const model = modelArg === undefined
  ? "kev" // decision model family; nimble-v3 and nemotron-3.5-decision also work
  : modelArg.slice("--model=".length);
const showHelp = process.argv.includes("--help") || process.argv.includes("-h");
const ollamaUrl = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";

function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "node_modules") continue;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

function classOf(content) {
  const match = content.match(/^\s*(?:export\s+)?class\s+([A-Za-z0-9_]+)/m);
  return match === null ? null : match[1];
}

async function requestOnce(filePath, content) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(`${ollamaUrl}/v1/systemone`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        state: `File: ${filePath}\n\n${content}`,
        questions: {
          matches: {
            type: "noul",
            instructions:
              "Can the class name be improved to better reflect what the class actually does?",
            criteria: {
              true: "The class name can be improved to better reflect its responsibilities",
              false: "The class name matches perfectly its responsibilities",
            },
          },
        },
      }),
    });
    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        if (typeof body.error === "string") detail = `: ${body.error}`;
      } catch {
        // keep the status-only message when the body is not JSON
      }
      const error = new Error(
        `Ollama responded with status ${response.status}${detail}`,
      );
      error.status = response.status;
      throw error;
    }
    const data = await response.json();
    const matches = data.answers?.matches;
    if (matches?.type !== "noul" || typeof matches.noul !== "number") {
      throw new Error("The decision model returned an unexpected answer.");
    }
    return Number(matches.noul.toFixed(4));
  } finally {
    clearTimeout(timeout);
  }
}

async function nameMatchesProbability(filePath, content) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await requestOnce(filePath, content);
    } catch (error) {
      lastError = error;
      if (error.status === 404 || error.status === 400) break;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }
  throw lastError;
}

function printHelp() {
  process.stdout.write([
    "Usage: npm run analyze:naming -- [options]",
    "",
    "Sends each src/ file, unmodified, to a local Ollama decision model and",
    "prints, per file, the probability that the class name can be improved to",
    "better reflect what the class does. Files without a class are listed as",
    "'no class'.",
    "",
    "Options:",
    "  --model=<name>   Decision model name. Default: kev.",
    "  -h, --help       Show this help and exit.",
    "",
    "Requires Ollama v0.40.4+ and the model pulled. On Linux prefer a GGUF",
    "tag, for example --model=kev:9b-q4_K_M.",
    "",
  ].join("\n"));
}

async function main() {
  const sourceFiles = collectSourceFiles(srcRoot).sort();
  const results = [];
  const skipped = [];
  const errors = [];

  for (let index = 0; index < sourceFiles.length; index++) {
    const fullPath = sourceFiles[index];
    const filePath = relative(projectRoot, fullPath);
    const content = readFileSync(fullPath, "utf8");
    const className = classOf(content);
    if (className === null) {
      skipped.push(filePath);
      continue;
    }

    process.stderr.write(
      `[analyze-naming] ${index + 1}/${sourceFiles.length} ${filePath}\n`,
    );
    try {
      const probability = await nameMatchesProbability(
        filePath,
        content,
      );
      results.push({ filePath, className, probability });
    } catch (error) {
      if (/fetch failed|ECONNREFUSED|connect/i.test(String(error.message))) {
        process.stderr.write(
          `Cannot reach Ollama at ${ollamaUrl}. Start it with: ollama serve\n`
          + `Then pull a decision model: ollama pull ${model}\n`,
        );
        process.exit(1);
      }
      errors.push({ filePath, className, message: error.message });
    }
  }

  results.sort((first, second) =>
    first.probability - second.probability
    || first.filePath.localeCompare(second.filePath),
  );

  for (const { filePath, className, probability } of results) {
    const verdict = probability >= 0.5 ? "review" : "ok";
    process.stdout.write(
      `${filePath}  ${className}  ${verdict}  p(improve)=${probability}\n`,
    );
  }
  for (const filePath of skipped) {
    process.stdout.write(`${filePath}  (no class)\n`);
  }

  if (errors.length > 0) {
    process.stderr.write("\nErrors:\n");
    for (const { filePath, className, message } of errors) {
      process.stderr.write(`- ${filePath} (${className}): ${message}\n`);
    }
    process.exit(1);
  }
}

const isMain = process.argv[1] !== undefined
  && import.meta.url === `file://${process.argv[1]}`;

if (isMain && showHelp) {
  printHelp();
} else if (isMain) {
  await main();
}
