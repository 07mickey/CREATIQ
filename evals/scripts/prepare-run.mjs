#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const TASK_MODES = {
  "task-01": "create",
  "task-02": "redesign",
  "task-03": "create",
  "task-04": "create",
  "task-05": "audit",
};

function parseArgs(argv) {
  const args = { task: "task-01", adapter: "antigravity", outDir: path.join(os.tmpdir(), "creatiq-evals") };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--task" && argv[i + 1]) args.task = argv[++i];
    else if (argv[i] === "--adapter" && argv[i + 1]) args.adapter = argv[++i];
    else if (argv[i] === "--out" && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
  }
  return args;
}

function assertNoAncestorContamination(dir) {
  const markers = [".creatiq", ".agents", ".claude", "AGENTS.md", "CLAUDE.md", "GEMINI.md"];
  let cur = path.resolve(dir);
  while (true) {
    for (const m of markers) {
      const candidate = path.join(cur, m);
      if (fs.existsSync(candidate)) {
        throw new Error(`Contamination detected in ancestor path: ${candidate}`);
      }
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
}

const opts = parseArgs(process.argv);
const fixtureDir = path.join(REPO_ROOT, "evals", "fixtures", opts.task);
if (!fs.existsSync(fixtureDir)) {
  console.error(`Unknown task fixture: ${opts.task}`);
  process.exit(1);
}

const runId = `${opts.task}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
const runDir = path.join(opts.outDir, runId);
const runA = path.join(runDir, "run-a");
const runB = path.join(runDir, "run-b");

fs.mkdirSync(runDir, { recursive: true });
fs.cpSync(fixtureDir, runA, { recursive: true });
fs.cpSync(fixtureDir, runB, { recursive: true });

assertNoAncestorContamination(runA);

const taskMode = TASK_MODES[opts.task] ?? "create";
const cliPath = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");
execFileSync(
  "node",
  [cliPath, "install", runB, "--target", opts.adapter, "--task", taskMode, "--apply"],
  { cwd: REPO_ROOT, encoding: "utf8" }
);

const manifest = {
  runId,
  task: opts.task,
  taskMode,
  adapter: opts.adapter,
  createdAt: new Date().toISOString(),
  runA,
  runB,
};
fs.writeFileSync(path.join(runDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest, null, 2));
