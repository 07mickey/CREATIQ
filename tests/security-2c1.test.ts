import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../src/validator/index.js";
import {
  acquireProjectLock,
  applyInstallationPlan,
  loadInstallationState,
  recoverInstallation,
  releaseProjectLock,
  rollbackInstallation,
  safeWriteFile,
  sha256,
} from "../src/installer/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const INSTALLER_MOD = path.join(REPO_ROOT, "dist", "src", "installer", "index.js");

function makeTempDir(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-2c1-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 2C.1 — TOCTOU, Crash Recovery, Concurrency & Adapter Validation", () => {
  it("blocks symlink substitution and unexpected file modification between check and write (TOCTOU)", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "toctou-app" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Original\n");
    });
    const outside = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "outside.md"), "DO NOT OVERWRITE");
    });

    // Symlink substitution right before safeWriteFile
    fs.mkdirSync(path.join(proj, ".agents", "rules"), { recursive: true });
    fs.symlinkSync(
      path.join(outside, "outside.md"),
      path.join(proj, ".agents", "rules", "creatiq-evil.md")
    );
    assert.throws(
      () => safeWriteFile(proj, ".agents/rules/creatiq-evil.md", "pwned", null),
      /Symlink rejected|Symlink escape/
    );
    assert.equal(fs.readFileSync(path.join(outside, "outside.md"), "utf8"), "DO NOT OVERWRITE");

    // Modified target file after inspection/backup -> TOCTOU conflict triggers rollback
    const res = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "claude-code",
      confirmMerge: true,
      onBeforeFileWrite: (_idx, relPath) => {
        if (relPath === "CLAUDE.md") {
          fs.writeFileSync(path.join(proj, "CLAUDE.md"), "# Concurrent user edit!\n");
        }
      },
    });
    assert.equal(res.status, "rolled_back");
    assert.ok(res.errors.some((e) => e.includes("TOCTOU conflict")));
  });

  it("recovers safely from an actual SIGKILL mid-flight process termination and preserves user edits", async () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "crash-app" }));
    });

    // Spawn child process that self-terminates with SIGKILL after writing 2 files
    const script = `
      import { applyInstallationPlan } from ${JSON.stringify(INSTALLER_MOD)};
      applyInstallationPlan({
        frameworkRoot: ${JSON.stringify(REPO_ROOT)},
        targetProject: ${JSON.stringify(proj)},
        adapterTarget: "antigravity",
        onBeforeFileWrite: (idx) => {
          if (idx === 2) process.kill(process.pid, "SIGKILL");
        }
      });
    `;
    const child = spawnSync("node", ["--input-type=module", "-e", script], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(child.signal, "SIGKILL");

    // Verify durable APPLYING journal and stale lock exist
    const { state } = loadInstallationState(proj);
    assert.equal(state.transactionJournal.length, 1);
    assert.equal(state.transactionJournal[0].state, "APPLYING");
    assert.equal(state.transactionJournal[0].filesModified.length, 2);
    assert.equal(fs.existsSync(path.join(proj, ".creatiq", "install.lock")), true);

    // New installation must be blocked while incomplete transaction exists
    const blocked = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
    });
    assert.equal(blocked.status, "blocked");
    assert.ok(blocked.errors.some((e) => e.includes("Incomplete transaction")));

    // Recover cleanly
    const rec = recoverInstallation(proj);
    assert.equal(rec.status, "ROLLED_BACK");
    assert.equal(rec.lockCleared, true);
    assert.equal(rec.removedFiles.length, 2);
    assert.equal(fs.existsSync(path.join(proj, ".agents", "rules")), false);

    const afterState = loadInstallationState(proj).state;
    assert.equal(afterState.transactionJournal[0].state, "ROLLED_BACK");
    assert.ok(afterState.auditHistory.some((a) => a.eventType === "recovery_operation"));
  });

  it("refuses to overwrite user-modified files during crash recovery (RECOVERY_REQUIRED)", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "crash-edit" }));
    });

    const script = `
      import { applyInstallationPlan } from ${JSON.stringify(INSTALLER_MOD)};
      applyInstallationPlan({
        frameworkRoot: ${JSON.stringify(REPO_ROOT)},
        targetProject: ${JSON.stringify(proj)},
        adapterTarget: "antigravity",
        onBeforeFileWrite: (idx) => {
          if (idx === 2) process.kill(process.pid, "SIGKILL");
        }
      });
    `;
    const child = spawnSync("node", ["--input-type=module", "-e", script], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(child.signal, "SIGKILL");

    const { state } = loadInstallationState(proj);
    const modifiedRel = state.transactionJournal[0].filesModified[0];
    fs.appendFileSync(path.join(proj, modifiedRel), "\n# Developer manual edit\n");

    const rec = recoverInstallation(proj);
    assert.equal(rec.status, "RECOVERY_REQUIRED");
    assert.ok(rec.conflicts.length >= 1);
    assert.ok(fs.readFileSync(path.join(proj, modifiedRel), "utf8").includes("Developer manual edit"));
  });

  it("blocks concurrent installations across two child processes and prevents forged lock release", async () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "conc-app" }));
    });

    const lockA = acquireProjectLock(proj, "op_parent");
    try {
      // Child process attempting concurrent install must be blocked
      const childScript = `
        import { applyInstallationPlan } from ${JSON.stringify(INSTALLER_MOD)};
        const res = applyInstallationPlan({
          frameworkRoot: ${JSON.stringify(REPO_ROOT)},
          targetProject: ${JSON.stringify(proj)},
          adapterTarget: "agents-md",
        });
        console.log(JSON.stringify(res));
      `;
      const child = spawnSync("node", ["--input-type=module", "-e", childScript], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });
      assert.equal(child.status, 0, child.stderr);
      const res = JSON.parse(child.stdout) as { status: string; errors: string[] };
      assert.equal(res.status, "blocked");
      assert.ok(res.errors.some((e) => e.includes("Concurrent installation blocked")));

      // Child process attempting to forge releaseProjectLock must fail
      const forgeScript = `
        import { releaseProjectLock } from ${JSON.stringify(INSTALLER_MOD)};
        releaseProjectLock(${JSON.stringify(proj)}, ${JSON.stringify(lockA)});
      `;
      const forge = spawnSync("node", ["--input-type=module", "-e", forgeScript], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });
      assert.notEqual(forge.status, 0);
      assert.match(forge.stderr, /Refusing to release lock/);
    } finally {
      releaseProjectLock(proj, lockA);
    }
    assert.equal(fs.existsSync(path.join(proj, ".creatiq", "install.lock")), false);
  });

  it("validates generated Antigravity and Claude Code YAML frontmatter and enforces --confirm-merge scope", () => {
    const agyProj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "agy-val" }));
    });
    const agyRes = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: agyProj,
      adapterTarget: "antigravity",
    });
    assert.equal(agyRes.status, "succeeded");

    for (const f of agyRes.changedFiles) {
      if (!f.path.startsWith(".agents/rules/") && !f.path.endsWith("/SKILL.md")) {
        continue; // Skip bundled supporting references/*.md
      }
      const content = fs.readFileSync(path.join(agyProj, f.path), "utf8");
      const fm = extractFrontmatter(content);
      assert.ok(fm, `Missing frontmatter in ${f.path}`);
      const parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
      if (f.path.startsWith(".agents/rules/")) {
        assert.ok(parsed.trigger === "always_on" || parsed.trigger === "model_decision");
        assert.equal(typeof parsed.description, "string");
      } else {
        assert.equal(typeof parsed.name, "string");
        assert.equal(typeof parsed.description, "string");
      }
    }

    // --confirm-merge on CLAUDE.md must NOT authorize an unapproved external resource
    const claudeProj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "cl-val" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# User CLAUDE\n");
    });
    const blockedRes = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: claudeProj,
      adapterTarget: "claude-code",
      confirmMerge: true,
      resourceIds: ["threejs"],
    });
    assert.equal(blockedRes.status, "blocked");
    assert.equal(fs.readFileSync(path.join(claudeProj, "CLAUDE.md"), "utf8"), "# User CLAUDE\n");
  });

  it("detects corrupted backup hash during rollback", () => {
    const proj = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "bkp-corrupt" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Original\n");
    });

    const applied = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "claude-code",
      confirmMerge: true,
    });
    assert.equal(applied.status, "succeeded");

    // Corrupt the backup file on disk
    const { state } = loadInstallationState(proj);
    const bkp = state.backups[0].files.find((f) => f.relativePath === "CLAUDE.md")!;
    fs.writeFileSync(path.join(proj, bkp.backupFilePath!), "CORRUPTED BACKUP");

    const rb = rollbackInstallation(proj, applied.operationId);
    assert.notEqual(rb.status, "rolled_back");
    assert.ok(rb.errors.some((e) => e.includes("Corrupted backup hash")));
    // Verify CLAUDE.md was not overwritten with corrupted backup
    assert.notEqual(sha256(fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8")), sha256("CORRUPTED BACKUP"));
  });
});
