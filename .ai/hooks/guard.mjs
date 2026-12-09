import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const policyPath = path.join(root, ".ai/policy.json");
const stateDir = path.join(root, ".ai/.state");
const grantPath = path.join(stateDir, "explicit-grants.json");

const policy = JSON.parse(fs.readFileSync(policyPath, "utf8"));
const payload = JSON.parse(fs.readFileSync(0, "utf8") || "{}");

function loadGrants() {
  try {
    return JSON.parse(fs.readFileSync(grantPath, "utf8"));
  } catch {
    return {};
  }
}

function saveGrants(grants) {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(grantPath, JSON.stringify(grants, null, 2));
}

// 1. Cuando el usuario envía un prompt: conceder o revocar permiso
if (payload.event === "prompt_submit") {
  const prompt = (payload.prompt || "").toLowerCase();
  const grants = loadGrants();
  const now = Math.floor(Date.now() / 1000);

  for (const file of policy.explicitApprovalFiles ?? []) {
    const mentioned = prompt.includes(file.toLowerCase());
    if (mentioned) {
      grants[file] = now + (policy.approvalTtlSeconds ?? 900);
    } else {
      delete grants[file]; // Si en el siguiente mensaje no lo pides, se revoca
    }
  }

  saveGrants(grants);
  process.exit(0);
}

// 2. Antes de ejecutar una herramienta: verificar si intenta tocar el archivo protegido
if (payload.event === "before_tool") {
  const target = `${payload.path || ""} ${payload.command || ""}`.toLowerCase();
  const grants = loadGrants();
  const now = Math.floor(Date.now() / 1000);

  for (const file of policy.explicitApprovalFiles ?? []) {
    if (target.includes(file.toLowerCase())) {
      const expiresAt = grants[file] ?? 0;
      if (now > expiresAt) {
        const msg =
          `BLOQUEADO: "${file}" está protegido. No puedes modificarlo ni sobrescribirlo ` +
          `a menos que el usuario lo mencione y autorice explícitamente en su mensaje.`;
        process.stderr.write(`${msg}\n`);
        process.exit(2);
      }
    }
  }
}

process.exit(0);