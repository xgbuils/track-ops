import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const reportPath = resolve(projectRoot, "report", "jscpd-report.json");

const TEST_FILE_PATTERN =
  /(^|[\\/])(__tests__|tests?|specs?|fixtures?|__mocks__)([\\/]|$)|\.(test|spec)\.[cm]?[jt]sx?$/i;

function isTestFile(name) {
  return TEST_FILE_PATTERN.test(name);
}

function locationKind(firstFile, secondFile) {
  const firstIsTest = isTestFile(firstFile.name);
  const secondIsTest = isTestFile(secondFile.name);

  if (firstIsTest && secondIsTest) return "test";
  if (!firstIsTest && !secondIsTest) return "production";
  return "mixed";
}

function classify(duplicate) {
  const kind = duplicate.kind ?? "exact";
  const location = locationKind(duplicate.firstFile, duplicate.secondFile);
  const severity = kind === "exact" && location === "production"
    ? "error"
    : "warning";

  return { kind, location, severity };
}

function formatFinding(duplicate) {
  const first = duplicate.firstFile;
  const second = duplicate.secondFile;
  return [
    `${first.name}:${first.start}-${first.end}`,
    "<=>",
    `${second.name}:${second.start}-${second.end}`,
    `(${duplicate.tokens} tokens, ${duplicate.lines} lines)`,
  ].join(" ");
}

let report;
try {
  report = JSON.parse(await readFile(reportPath, "utf8"));
} catch {
  process.stderr.write(
    `Missing jscpd report at ${reportPath}. Run "npm run cpd" first.\n`,
  );
  process.exitCode = 1;
  process.exit(1);
}

const duplicates = Array.isArray(report.duplicates) ? report.duplicates : [];
const errors = [];
const warnings = [];

for (const duplicate of duplicates) {
  const classification = classify(duplicate);
  const message = `${classification.kind} ${classification.location}: ${formatFinding(duplicate)}`;

  if (classification.severity === "error") {
    errors.push(message);
  } else {
    warnings.push(message);
  }
}

for (const warning of warnings) {
  process.stdout.write(`WARN ${warning}\n`);
}
for (const error of errors) {
  process.stdout.write(`ERROR ${error}\n`);
}

process.stdout.write(
  `Duplication policy: ${errors.length} error(s), ${warnings.length} warning(s).\n`,
);

if (errors.length > 0) {
  process.exitCode = 1;
}
