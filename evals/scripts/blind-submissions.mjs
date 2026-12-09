#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const runDir = process.argv[2] ? path.resolve(process.argv[2]) : "";
const candidates = ["run-a", "run-b", "run-c"].filter((d) => fs.existsSync(path.join(runDir, d)));
if (!runDir || candidates.length < 2) {
  console.error("Usage: node evals/scripts/blind-submissions.mjs <run-dir>");
  process.exit(1);
}

const STRIP_ENTRIES = [".creatiq", ".agents", ".claude", "AGENTS.md", "CLAUDE.md", "GEMINI.md"];
const blindedDir = path.join(runDir, "blinded");
fs.rmSync(blindedDir, { recursive: true, force: true });
fs.mkdirSync(blindedDir, { recursive: true });

// Fisher-Yates shuffle for unbiased blinding
const shuffled = [...candidates];
for (let i = shuffled.length - 1; i > 0; i--) {
  const j = crypto.randomInt(0, i + 1);
  [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
}

const key = { createdAt: new Date().toISOString() };
const outputPaths = {};

shuffled.forEach((srcName, idx) => {
  const label = `submission-${idx + 1}`;
  const dest = path.join(blindedDir, label);
  fs.cpSync(path.join(runDir, srcName), dest, { recursive: true });
  for (const entry of STRIP_ENTRIES) {
    fs.rmSync(path.join(dest, entry), { recursive: true, force: true });
  }
  key[label] = srcName;
  outputPaths[label] = dest;
});

fs.writeFileSync(path.join(blindedDir, "KEY.json"), JSON.stringify(key, null, 2));
console.log(JSON.stringify({ blindedDir, ...outputPaths }, null, 2));
