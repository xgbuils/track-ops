import fs from "node:fs";
import { spawnSync } from "node:child_process";

const raw = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
const eventName = raw.hook_event_name || raw.event || "";

let normalized = { event: "unknown" };

// Normalización de envío de prompt
if (["UserPromptSubmit", "BeforeAgent", "beforeSubmitPrompt"].includes(eventName)) {
  normalized = {
    event: "prompt_submit",
    prompt: raw.prompt ?? raw.user_prompt ?? ""
  };
}

// Normalización de uso de herramienta / edición
if (["PreToolUse", "BeforeTool", "beforeFileEdit"].includes(eventName)) {
  const input = raw.tool_input ?? raw.input ?? raw;
  normalized = {
    event: "before_tool",
    path: input.file_path ?? input.path ?? input.target_file ?? "",
    command: input.command ?? ""
  };
}

const res = spawnSync("node", [".ai/hooks/guard.mjs"], {
  input: JSON.stringify(normalized),
  encoding: "utf8"
});

if (res.status !== 0) {
  process.stderr.write(res.stderr || "Acción bloqueada por política del repositorio.\n");
  process.exit(2);
}

process.exit(0);