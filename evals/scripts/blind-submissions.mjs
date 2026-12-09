#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const runDir = process.argv[2] ? path.resolve(process.argv[2]) : "";
if (!runDir || !fs.existsSync(path.join(runDir, "run-a")) || !fs.existsSync(path.join(runDir, "run-b"))) {
  console.error("Usage: node evals/scripts/blind-submissions.mjs <run-dir>");
  process.exit(1);
}

const STRIP_ENTRIES = [".creatiq", ".agents", ".claude", "AGENTS.md", "CLAUDE.md", "GEMINI.md"];
const blindedDir = path.join(runDir, "blinded");
fs.rmSync(blindedDir, { recursive: true, force: true });
fs.mkdirSync(blindedDir, { recursive: true });

const swap = crypto.randomInt(0, 2) === 1;
const subXSource = swap ? "run-b" : "run-a";
const subYSource = swap ? "run-a" : "run-b";

for (const [label, srcName] of [["submission-x", subXSource], ["submission-y", subYSource]]) {
  const dest = path.join(blindedDir, label);
  fs.cpSync(path.join(runDir, srcName), dest, { recursive: true });
  for (const entry of STRIP_ENTRIES) {
    fs.rmSync(path.join(dest, entry), { recursive: true, force: true });
  }
}

const key = {
  createdAt: new Date().toISOString(),
  "submission-x": subXSource,
  "submission-y": subYSource,
};
fs.writeFileSync(path.join(blindedDir, "KEY.json"), JSON.stringify(key, null, 2));
console.log(JSON.stringify({ blindedDir, submissionX: path.join(blindedDir, "submission-x"), submissionY: path.join(blindedDir, "submission-y") }, null, 2));
