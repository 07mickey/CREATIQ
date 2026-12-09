import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyInstallationPlan, rollbackInstallation } from "../src/installer/index.js";
import { detectAdapters } from "../src/compiler/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const CLI_PATH = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");

function makeTempProject(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-adp-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 2C — Adapter Emitters & Full Lifecycle Integration", () => {
  it("preserves existing CLAUDE.md and requires explicit confirmation before merging", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "claude-app" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Team Rules\nAlways use pnpm.\n");
    });

    // Without confirmMerge -> blocked, CLAUDE.md untouched
    const blocked = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "claude-code",
      confirmMerge: false,
    });
    assert.equal(blocked.status, "blocked");
    assert.equal(
      fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8"),
      "# Team Rules\nAlways use pnpm.\n"
    );

    // With confirmMerge -> succeeds, preserves existing content, and detects as configured
    const applied = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "claude-code",
      confirmMerge: true,
    });
    assert.equal(applied.status, "succeeded");
    const merged = fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8");
    assert.ok(merged.includes("# Team Rules\nAlways use pnpm."));
    assert.ok(merged.includes("<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->"));

    const adapters = detectAdapters(proj);
    const claude = adapters.find((a) => a.target === "claude-code")!;
    assert.equal(claude.configurationStatus, "configured");
    assert.equal(claude.runtimeDetected, "unknown");
    assert.equal(claude.activationStatus, "unknown");

    // Full rollback restores original CLAUDE.md and removes .claude/skills/
    const rb = rollbackInstallation(proj, applied.operationId);
    assert.equal(rb.status, "rolled_back");
    assert.equal(
      fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8"),
      "# Team Rules\nAlways use pnpm.\n"
    );
  });

  it("supports AGENTS.md emitter and CLI install lifecycle (plan -> apply -> status -> rollback)", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "agents-app" }));
    });

    const preview = spawnSync(
      "node",
      [CLI_PATH, "install", proj, "--target", "agents-md", "--json"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(preview.status, 0, preview.stderr);
    assert.equal(fs.existsSync(path.join(proj, "AGENTS.md")), false);

    const apply = spawnSync(
      "node",
      [CLI_PATH, "install", proj, "--target", "agents-md", "--apply", "--json"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(apply.status, 0, apply.stderr);
    const applyJson = JSON.parse(apply.stdout) as { operationId: string; status: string };
    assert.equal(applyJson.status, "succeeded");
    assert.equal(fs.existsSync(path.join(proj, "AGENTS.md")), true);

    const status = spawnSync("node", [CLI_PATH, "install", proj, "--status", "--json"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(status.status, 0);
    const statusJson = JSON.parse(status.stdout) as {
      exists: boolean;
      state: { installedResources: unknown[] };
    };
    assert.equal(statusJson.exists, true);
    assert.equal(statusJson.state.installedResources.length, 1);

    const rb = spawnSync(
      "node",
      [CLI_PATH, "install", proj, "--rollback", applyJson.operationId, "--json"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(rb.status, 0, rb.stderr);
    assert.equal(fs.existsSync(path.join(proj, "AGENTS.md")), false);
  });
});
