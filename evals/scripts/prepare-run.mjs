#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const ORIGINAL_CREATIq_REF = "5e8aab5";
const TASK_MODES = {
  "task-01": "create",
  "task-02": "redesign",
  "task-03": "create",
  "task-04": "create",
  "task-05": "audit",
};

function parseArgs(argv) {
  const args = {
    task: "task-01",
    adapter: "antigravity",
    origRef: ORIGINAL_CREATIq_REF,
    outDir: path.join(os.tmpdir(), "creatiq-evals"),
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--task" && argv[i + 1]) args.task = argv[++i];
    else if (argv[i] === "--adapter" && argv[i + 1]) args.adapter = argv[++i];
    else if (argv[i] === "--orig-ref" && argv[i + 1]) args.origRef = argv[++i];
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

function hashDirectory(dir) {
  const hash = crypto.createHash("sha256");
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, entry.name);
      const rel = path.relative(dir, full);
      if (entry.isDirectory()) walk(full);
      else {
        hash.update(rel);
        hash.update(fs.readFileSync(full));
      }
    }
  }
  walk(dir);
  return hash.digest("hex");
}

function prepareOriginalCreatiqCli(ref, tmpRoot) {
  const origDir = path.join(tmpRoot, "_orig-creatiq");
  fs.mkdirSync(origDir, { recursive: true });
  const tarBuf = execFileSync("git", ["archive", "--format=tar", ref], { cwd: REPO_ROOT, maxBuffer: 50 * 1024 * 1024 });
  execFileSync("tar", ["-x", "-C", origDir], { input: tarBuf });
  fs.symlinkSync(path.join(REPO_ROOT, "node_modules"), path.join(origDir, "node_modules"));
  execFileSync("npm", ["run", "build"], { cwd: origDir, encoding: "utf8" });
  return path.join(origDir, "dist", "src", "cli", "index.js");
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
const runC = path.join(runDir, "run-c");

fs.mkdirSync(runDir, { recursive: true });
fs.cpSync(fixtureDir, runA, { recursive: true });
fs.cpSync(fixtureDir, runB, { recursive: true });
fs.cpSync(fixtureDir, runC, { recursive: true });

assertNoAncestorContamination(runA);

const taskMode = TASK_MODES[opts.task] ?? "create";
const origCliPath = prepareOriginalCreatiqCli(opts.origRef, runDir);
const headCliPath = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");

execFileSync(
  "node",
  [origCliPath, "install", runB, "--target", opts.adapter, "--task", taskMode, "--apply"],
  { cwd: path.dirname(path.dirname(path.dirname(path.dirname(origCliPath)))), encoding: "utf8" }
);
execFileSync(
  "node",
  [headCliPath, "install", runC, "--target", opts.adapter, "--task", taskMode, "--apply"],
  { cwd: REPO_ROOT, encoding: "utf8" }
);

// Clean up temporary _orig-creatiq checkout after installation
fs.rmSync(path.join(runDir, "_orig-creatiq"), { recursive: true, force: true });

const headCommit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
const manifest = {
  runId,
  task: opts.task,
  taskMode,
  adapter: opts.adapter,
  snapshotSha256: hashDirectory(fixtureDir),
  originalCreatiqRef: opts.origRef,
  improvedCreatiqRef: headCommit,
  createdAt: new Date().toISOString(),
  runA,
  runB,
  runC,
};
fs.writeFileSync(path.join(runDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest, null, 2));
