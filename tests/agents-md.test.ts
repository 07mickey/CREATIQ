import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  agentsMdEmitter,
  antigravityEmitter,
  claudeCodeEmitter,
  MAX_AGENTS_MD_BYTES_WARNING,
  validateAgentsMdWorkspace,
} from "../src/adapters/index.js";
import { detectAdapters, type AdapterTarget } from "../src/compiler/index.js";
import { applyInstallationPlan, rollbackInstallation } from "../src/installer/index.js";
import { loadCanonicalCatalog } from "../src/skills/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempDir(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-agentsmd-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 3C — Portable AGENTS.md Adapter & Cross-Adapter Consistency", () => {
  it("generates deterministic, frontmatter-free AGENTS.md and passes workspace validation", () => {
    const ws = makeTempDir((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "portable-app", dependencies: { react: "^19.0.0" } })
      );
    });

    const res = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "agents-md",
      task: "create",
    });
    assert.equal(res.status, "succeeded", res.errors.join("; "));

    const conf = validateAgentsMdWorkspace(ws);
    assert.equal(conf.valid, true, conf.errors.join("\n"));
    assert.equal(conf.filesChecked, 1);

    const content = fs.readFileSync(path.join(ws, "AGENTS.md"), "utf8");
    assert.equal(/^---/.test(content), false);
    assert.ok(content.includes("<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->"));
    assert.ok(content.includes("<!-- creatiq-source:"));
    assert.ok(content.includes("Governance & Resource Safety"));
  });

  it("preserves existing root and nested AGENTS.md, supports idempotency and rollback", () => {
    const ws = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "existing-agents" }));
      fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Team Guidelines\nRun npm test.\n");
      fs.mkdirSync(path.join(dir, "packages", "web"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "packages", "web", "AGENTS.md"),
        "# Nested Web Instructions\n"
      );
    });

    // Without confirmMerge -> blocked, original AGENTS.md untouched
    const blocked = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "agents-md",
      confirmMerge: false,
    });
    assert.equal(blocked.status, "blocked");
    assert.equal(
      fs.readFileSync(path.join(ws, "AGENTS.md"), "utf8"),
      "# Team Guidelines\nRun npm test.\n"
    );

    // With confirmMerge -> merges safely, preserves user & nested content
    const applied = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "agents-md",
      confirmMerge: true,
    });
    assert.equal(applied.status, "succeeded");
    const merged = fs.readFileSync(path.join(ws, "AGENTS.md"), "utf8");
    assert.ok(merged.includes("# Team Guidelines\nRun npm test."));
    assert.equal(
      fs.readFileSync(path.join(ws, "packages", "web", "AGENTS.md"), "utf8"),
      "# Nested Web Instructions\n"
    );

    const adapters = detectAdapters(ws);
    const ag = adapters.find((a) => a.target === "agents-md")!;
    assert.equal(ag.configurationStatus, "configured");
    assert.equal(ag.runtimeDetected, "unknown");
    assert.equal(ag.activationStatus, "unknown");

    // Idempotent second run
    const second = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "agents-md",
      confirmMerge: true,
    });
    assert.equal(second.changedFiles.length, 0);

    // Rollback restores exact original AGENTS.md
    const rb = rollbackInstallation(ws, applied.operationId);
    assert.equal(rb.status, "rolled_back");
    assert.equal(
      fs.readFileSync(path.join(ws, "AGENTS.md"), "utf8"),
      "# Team Guidelines\nRun npm test.\n"
    );
  });

  it("rejects YAML frontmatter, duplicate/malformed markers, broken links, and warns on large size", () => {
    const badWs = makeTempDir((dir) => {
      fs.writeFileSync(
        path.join(dir, "AGENTS.md"),
        [
          "---",
          "title: Not allowed",
          "---",
          "<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->",
          "See [Broken](./missing.md)",
          "<!-- END CREATIQ MANAGED BLOCK: creatiq-core -->",
          "<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->",
          "x".repeat(MAX_AGENTS_MD_BYTES_WARNING + 100),
        ].join("\n")
      );
    });

    const conf = validateAgentsMdWorkspace(badWs);
    assert.equal(conf.valid, false);
    assert.ok(conf.errors.some((e) => e.includes("without YAML frontmatter")));
    assert.ok(conf.errors.some((e) => e.includes("duplicate")));
    assert.ok(conf.errors.some((e) => e.includes("Broken relative link")));
    assert.ok(conf.warnings.some((w) => w.includes("exceeds")));
  });

  it("verifies determinism and governance consistency across all 3 adapters", () => {
    const modules = Array.from(loadCanonicalCatalog(REPO_ROOT).values());

    for (const emitter of [antigravityEmitter, claudeCodeEmitter, agentsMdEmitter]) {
      const run1 = emitter.emit(REPO_ROOT, modules);
      const run2 = emitter.emit(REPO_ROOT, modules);
      assert.deepEqual(run1.emissions, run2.emissions, `${emitter.target} must be deterministic`);
    }

    const targets: AdapterTarget[] = ["antigravity", "claude-code", "agents-md"];
    for (const target of targets) {
      const ws = makeTempDir((dir) => {
        fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "cross-app" }));
      });
      const blocked = applyInstallationPlan({
        frameworkRoot: REPO_ROOT,
        targetProject: ws,
        adapterTarget: target,
        resourceIds: ["threejs"],
      });
      assert.equal(blocked.status, "blocked", `${target} must block unapproved threejs`);
    }
  });
});
