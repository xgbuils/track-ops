import { readdir, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ignoredDirectories = new Set([".git", "node_modules", "coverage"]);
const architectureTestDirectories = new Set(["src/__tests__"]);
const testFiles = [];

async function collectTestFiles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        await collectTestFiles(join(directory, entry.name));
      }
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".test.ts")) {
      testFiles.push(join(directory, entry.name));
    }
  }
}

await collectTestFiles(projectRoot);

const errors = [];
for (const testFile of testFiles) {
  const testDirectory = dirname(testFile);
  if (testDirectory.split(/[\\/]/).at(-1) !== "__tests__") {
    errors.push(`${relative(projectRoot, testFile)} must be inside a __tests__ directory.`);
    continue;
  }

  if (architectureTestDirectories.has(relative(projectRoot, testDirectory))) {
    continue;
  }

  const baseName = basename(testFile, ".test.ts");
  const className = baseName.split(".", 1)[0];
  const classFile = join(dirname(testDirectory), `${className}.ts`);

  try {
    if (!(await stat(classFile)).isFile()) {
      errors.push(`${relative(projectRoot, testFile)} has no sibling ${className}.ts file.`);
    }
  } catch {
    errors.push(`${relative(projectRoot, testFile)} has no sibling ${className}.ts file.`);
  }
}

if (errors.length > 0) {
  process.stderr.write("Test file layout errors:\n");
  for (const error of errors) process.stderr.write(`- ${error}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Test file layout is valid (${testFiles.length} files).\n`);
}
