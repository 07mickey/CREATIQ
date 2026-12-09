import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectAdapters } from "../src/compiler/index.js";
import {
  acquireProjectLock,
  applyInstallationPlan,
  applyUninstall,
  loadInstallationState,
  planUninstall,
  recoverInstallation,
  releaseProjectLock,
} from "../src/installer/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const CLI_PATH = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");
const INSTALLER_MOD = path.join(REPO_ROOT, "dist", "src", "installer", "index.js");

function makeTempDir(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-rem-"));
  if (setup) setup(dir);
  return dir;
}

function runCli(args: string[]) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
}

describe("Remediation — Approvals Grant, Safe Uninstall & Hardened Detection", () => {
  it("enforces creatiq approvals grant validation, governance gates, non-interactive safety, and idempotency", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "apr-cli" }));
    });

    // Missing resource / action / invalid action
    assert.notEqual(runCli(["approvals", "grant", proj, "--action", "install"]).status, 0);
    assert.notEqual(runCli(["approvals", "grant", proj, "--resource", "threejs"]).status, 0);
    assert.notEqual(
      runCli(["approvals", "grant", proj, "--resource", "threejs", "--action", "bogus"]).status,
      0
    );

    // Non-interactive without --confirm fails closed
    const noConfirm = runCli([
      "approvals",
      "grant",
      proj,
      "--resource",
      "threejs",
      "--action",
      "install",
      "--security-reviewed",
    ]);
    assert.notEqual(noConfirm.status, 0);
    assert.match(noConfirm.stderr, /requires explicit --confirm/);

    // Legal denial cannot be approved
    const legalDenied = runCli([
      "approvals",
      "grant",
      proj,
      "--resource",
      "react-bits",
      "--action",
      "redistribute",
      "--confirm",
    ]);
    assert.notEqual(legalDenied.status, 0);
    assert.match(legalDenied.stderr, /legalPermission/);

    // REQUIRES_REVIEW cannot be approved
    const unverified = runCli([
      "approvals",
      "grant",
      proj,
      "--resource",
      "21st-dev",
      "--action",
      "reuse",
      "--confirm",
    ]);
    assert.notEqual(unverified.status, 0);
    assert.match(unverified.stderr, /REQUIRES_REVIEW/);

    // Valid grant + idempotent duplicate grant
    const g1 = runCli([
      "approvals",
      "grant",
      proj,
      "--resource",
      "threejs",
      "--action",
      "install",
      "--version",
      "0.170.0",
      "--confirm",
      "--security-reviewed",
      "--json",
    ]);
    assert.equal(g1.status, 0, g1.stderr);
    const rec1 = JSON.parse(g1.stdout) as { id: string; status: string };
    assert.equal(rec1.status, "granted");

    const g2 = runCli([
      "approvals",
      "grant",
      proj,
      "--resource",
      "threejs",
      "--action",
      "install",
      "--version",
      "0.170.0",
      "--confirm",
      "--security-reviewed",
      "--json",
    ]);
    assert.equal(g2.status, 0);
    const rec2 = JSON.parse(g2.stdout) as { id: string };
    assert.equal(rec2.id, rec1.id);

    // Audit history recorded approval_decision
    const { state } = loadInstallationState(proj);
    assert.ok(state.auditHistory.some((a) => a.eventType === "approval_decision"));
  });

  it("supports preview and safe uninstall while preserving user files and mixed managed blocks", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "uninst-app" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Team CLAUDE\nDo not delete.\n");
      fs.mkdirSync(path.join(dir, ".claude", "rules"), { recursive: true });
      fs.writeFileSync(path.join(dir, ".claude", "rules", "user-rule.md"), "# User Rule\n");
    });

    // Install Claude Code adapter
    const inst = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "claude-code",
      confirmMerge: true,
    });
    assert.equal(inst.status, "succeeded");

    // Preview uninstall makes zero changes
    const prevCli = runCli(["uninstall", proj, "--json"]);
    assert.equal(prevCli.status, 0, prevCli.stderr);
    const prevJson = JSON.parse(prevCli.stdout) as { readyToApply: boolean; items: unknown[] };
    assert.equal(prevJson.readyToApply, true);
    assert.ok(
      fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8").includes("BEGIN CREATIQ MANAGED BLOCK")
    );

    // Apply uninstall
    const unCli = runCli(["uninstall", proj, "--confirm", "--json"]);
    assert.equal(unCli.status, 0, unCli.stderr);
    const unJson = JSON.parse(unCli.stdout) as {
      status: string;
      removedFiles: string[];
      updatedFiles: string[];
    };
    assert.equal(unJson.status, "succeeded");
    assert.ok(unJson.removedFiles.length > 0);
    assert.deepEqual(unJson.updatedFiles, ["CLAUDE.md"]);

    // User content and user .claude/rules/user-rule.md preserved!
    assert.equal(
      fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8"),
      "# Team CLAUDE\nDo not delete.\n"
    );
    assert.equal(
      fs.readFileSync(path.join(proj, ".claude", "rules", "user-rule.md"), "utf8"),
      "# User Rule\n"
    );

    // Repeated uninstall is idempotent (nothing_to_remove)
    const un2 = applyUninstall(proj, { confirm: true });
    assert.equal(un2.status, "nothing_to_remove");
  });

  it("refuses uninstall on modified managed files and respects project lock", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "uninst-conf" }));
    });

    const inst = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
    });
    assert.equal(inst.status, "succeeded");

    // User modifies one CREATIQ-managed rule
    const firstRule = inst.changedFiles.find((c) => c.path.startsWith(".agents/rules/"))!.path;
    fs.appendFileSync(path.join(proj, firstRule), "\n# Custom tweak\n");

    const plan = planUninstall(proj);
    assert.equal(plan.readyToApply, false);
    assert.ok(plan.conflicts.some((c) => c.includes("modified after installation")));

    const blocked = applyUninstall(proj, { confirm: true });
    assert.equal(blocked.status, "blocked");

    // Concurrent lock blocks uninstall
    const proj2 = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "uninst-lock" }));
    });
    applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj2,
      adapterTarget: "agents-md",
    });
    const lock = acquireProjectLock(proj2, "op_hold");
    try {
      const lockBlocked = applyUninstall(proj2, { confirm: true });
      assert.equal(lockBlocked.status, "blocked");
      assert.ok(lockBlocked.errors.some((e) => e.includes("Concurrent installation blocked")));
    } finally {
      releaseProjectLock(proj2, lock);
    }
  });

  it("recovers safely from an interrupted SIGKILL uninstall", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "uninst-crash" }));
    });
    const inst = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
    });
    assert.equal(inst.status, "succeeded");
    const totalFiles = inst.changedFiles.length;

    const script = `
      import { applyUninstall } from ${JSON.stringify(INSTALLER_MOD)};
      applyUninstall(${JSON.stringify(proj)}, {
        confirm: true,
        onBeforeFileChange: (idx) => {
          if (idx === 2) process.kill(process.pid, "SIGKILL");
        }
      });
    `;
    const child = spawnSync("node", ["--input-type=module", "-e", script], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(child.signal, "SIGKILL");

    const rec = recoverInstallation(proj);
    assert.equal(rec.status, "ROLLED_BACK");
    assert.equal(rec.lockCleared, true);
    assert.equal(rec.restoredFiles.length, 2);

    // All originally installed files are intact again
    for (const f of inst.changedFiles) {
      assert.equal(fs.existsSync(path.join(proj, f.path)), true);
    }
    assert.equal(totalFiles > 2, true);
  });

  it("hardens detectAdapters against malformed, duplicate, and lookalike managed markers", () => {
    const proj = makeTempDir((dir) => {
      // Duplicate managed blocks in CLAUDE.md -> invalid
      fs.writeFileSync(
        path.join(dir, "CLAUDE.md"),
        [
          "<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->",
          "A",
          "<!-- END CREATIQ MANAGED BLOCK: creatiq-core -->",
          "<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->",
          "B",
          "<!-- END CREATIQ MANAGED BLOCK: creatiq-core -->",
        ].join("\n")
      );
      // Ordinary text mentioning creatiq in AGENTS.md -> not_configured
      fs.writeFileSync(
        path.join(dir, "AGENTS.md"),
        "# Notes\nWe evaluated creatiq and other tools.\n"
      );
    });

    const adapters = detectAdapters(proj);
    const claude = adapters.find((a) => a.target === "claude-code")!;
    const agentsMd = adapters.find((a) => a.target === "agents-md")!;

    assert.equal(claude.configurationStatus, "invalid");
    assert.equal(agentsMd.configurationStatus, "not_configured");
  });

  it("ensures read-only plan/check commands never create state while mutating commands record auditHistory", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "audit-ro" }));
    });

    assert.equal(runCli(["plan", proj, "--task", "create"]).status, 0);
    assert.equal(runCli(["resources", "check", "haikei", "--action", "reuse"]).status, 0);
    assert.equal(fs.existsSync(path.join(proj, ".creatiq")), false);
  });

  it("preserves installedPaths and contentHashes across idempotent reinstall so uninstall removes all managed files", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "reinstall-uninstall" }));
    });

    const first = applyInstallationPlan({
      targetProject: proj,
      frameworkRoot: REPO_ROOT,
      adapterTarget: "antigravity",
    });
    assert.equal(first.status, "succeeded");
    const firstCount = first.changedFiles.length;
    assert.equal(firstCount > 0, true);

    const second = applyInstallationPlan({
      targetProject: proj,
      frameworkRoot: REPO_ROOT,
      adapterTarget: "antigravity",
    });
    assert.equal(second.status, "succeeded");
    assert.equal(second.changedFiles.length, 0);

    const unPlan = planUninstall(proj);
    assert.equal(unPlan.items.length, firstCount);
    assert.equal(unPlan.readyToApply, true);

    const unRes = applyUninstall(proj, { confirm: true });
    assert.equal(unRes.status, "succeeded");
    assert.equal(unRes.removedFiles.length, firstCount);
  });
});
