import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applyInstallationPlan,
  applyUninstall,
  assertSafeContent,
  checkScopedApproval,
  createScopedApproval,
  loadInstallationState,
  MAX_EMITTED_FILE_BYTES,
  planInstallation,
  planUninstall,
  recordExplicitApproval,
  resolveSafeTargetPath,
  revokeApprovalInProject,
  rollbackInstallation,
  upsertManagedBlock,
} from "../src/installer/index.js";
import { inspectProject } from "../src/inspector/index.js";
import { recommendSkills } from "../src/skills/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempProject(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-inst-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 2C — Scoped Approvals, File Safety, State & Rollback", () => {
  it("enforces exact approval scope, expiration, revocation, rejection, and evidence invalidation", () => {
    const projA = makeTempProject();
    const apr = createScopedApproval({
      planId: "plan_1",
      resourceId: "threejs",
      action: "install",
      version: "0.170.0",
      targetProject: projA,
      environment: "local-dev",
      status: "granted",
      source: "explicit-cli-flag",
      evidenceSummary: "MIT@2026-12-09",
      expiresAt: "2099-01-01T00:00:00Z",
    });

    // Valid exact scope
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "install",
        version: "0.170.0",
        targetProject: projA,
        environment: "local-dev",
        expectedEvidenceSummary: "MIT@2026-12-09",
      }).valid,
      true
    );

    // Wrong project, wrong action, wrong version -> missing
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "install",
        version: "0.170.0",
        targetProject: "/tmp/other-project",
        environment: "local-dev",
      }).status,
      "missing"
    );
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "reuse",
        version: "0.170.0",
        targetProject: projA,
        environment: "local-dev",
      }).status,
      "missing"
    );
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "install",
        version: "0.171.0",
        targetProject: projA,
        environment: "local-dev",
      }).status,
      "missing"
    );

    // Changed evidence -> invalidated
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "install",
        version: "0.170.0",
        targetProject: projA,
        environment: "local-dev",
        expectedEvidenceSummary: "CHANGED_LICENSE",
      }).status,
      "invalidated"
    );

    // Expired -> expired
    assert.equal(
      checkScopedApproval([apr], {
        resourceId: "threejs",
        action: "install",
        version: "0.170.0",
        targetProject: projA,
        environment: "local-dev",
        now: new Date("2100-01-01T00:00:00Z"),
      }).status,
      "expired"
    );

    // Persisted grant + revoke + rejection
    const granted = recordExplicitApproval({
      projectRoot: projA,
      planId: "plan_1",
      resourceId: "animejs",
      action: "install",
      decision: "granted",
      evidenceSummary: "MIT",
    });
    const revoked = revokeApprovalInProject(projA, granted.id);
    assert.equal(revoked.status, "revoked");

    const { state } = loadInstallationState(projA);
    assert.equal(
      checkScopedApproval(state.approvalRecords, {
        resourceId: "animejs",
        action: "install",
        version: "unversioned",
        targetProject: projA,
        environment: "local-dev",
      }).status,
      "revoked"
    );

    recordExplicitApproval({
      projectRoot: projA,
      planId: "plan_2",
      resourceId: "motion",
      action: "install",
      decision: "rejected",
      evidenceSummary: "MIT",
    });
    const { state: state2 } = loadInstallationState(projA);
    assert.equal(
      checkScopedApproval(state2.approvalRecords, {
        resourceId: "motion",
        action: "install",
        version: "unversioned",
        targetProject: projA,
        environment: "local-dev",
      }).status,
      "rejected"
    );
  });

  it("blocks path traversal, symlink escape, unexpected file types, and oversized content", () => {
    const proj = makeTempProject();
    const outsideDir = makeTempProject();
    fs.writeFileSync(path.join(outsideDir, "secret.md"), "outside");

    assert.throws(() => resolveSafeTargetPath(proj, "../escape.md"), /Path traversal/);
    assert.throws(() => resolveSafeTargetPath(proj, "/tmp/abs.md"), /absolute paths/);
    assert.throws(() => resolveSafeTargetPath(proj, "bad\0.md"), /null byte/);

    const symlinkPath = path.join(proj, "link-out");
    fs.symlinkSync(outsideDir, symlinkPath);
    assert.throws(
      () => resolveSafeTargetPath(proj, "link-out/secret.md"),
      /Symlink rejected|Symlink escape/
    );

    assert.throws(() => assertSafeContent("echo pwn", "evil.sh"), /Unexpected file type/);
    assert.throws(
      () => assertSafeContent("x".repeat(MAX_EMITTED_FILE_BYTES + 1), "huge.md"),
      /exceeds safety size limit/
    );
  });

  it("refuses corrupted or unsupported-version state files without overwriting", () => {
    const proj = makeTempProject((dir) => {
      fs.mkdirSync(path.join(dir, ".creatiq"), { recursive: true });
      fs.writeFileSync(path.join(dir, ".creatiq", "installation-state.json"), "{corrupted json");
    });
    assert.throws(() => loadInstallationState(proj), /Corrupted installation state/);

    const projBadVer = makeTempProject((dir) => {
      fs.mkdirSync(path.join(dir, ".creatiq"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".creatiq", "installation-state.json"),
        JSON.stringify({ schemaVersion: "99.0.0" })
      );
    });
    assert.throws(() => loadInstallationState(projBadVer), /Unsupported installation state/);
  });

  it("handles managed blocks safely, detects marker tampering, and is idempotent", () => {
    const orig = "# User Header\nKeep this.\n";
    const inserted = upsertManagedBlock(orig, "creatiq-core", "Rule 1");
    assert.ok(inserted.includes("# User Header\nKeep this."));
    assert.ok(inserted.includes("<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->"));

    const updated = upsertManagedBlock(inserted, "creatiq-core", "Rule 1\nRule 2");
    assert.ok(updated.includes("# User Header\nKeep this."));
    assert.ok(updated.includes("Rule 2"));

    // Duplicate markers throw
    assert.throws(
      () => upsertManagedBlock(`${inserted}\n${inserted}`, "creatiq-core", "X"),
      /duplicate/
    );

    // Malformed markers throw
    assert.throws(
      () => upsertManagedBlock("<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->", "creatiq-core", "X"),
      /malformed/
    );
  });

  it("recovers from mid-flight failure and refuses destructive rollback if user edited file", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "rb-app" }));
    });

    // Mid-flight failure auto-rolls back
    const failed = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
      simulateMidFlightError: true,
    });
    assert.equal(failed.status, "rolled_back");
    assert.equal(fs.existsSync(path.join(proj, ".agents", "rules")), false);

    // Clean install succeeds
    const ok = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
    });
    assert.equal(ok.status, "succeeded");
    assert.equal(ok.verificationPassed, true);

    // Idempotent second run changes 0 files
    const second = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
    });
    assert.equal(second.status, "succeeded");
    assert.equal(second.changedFiles.length, 0);

    // Modify one installed file locally -> rollback refuses to overwrite that file
    const firstChanged = ok.changedFiles[0].path;
    fs.appendFileSync(path.join(proj, firstChanged), "\n# User edit\n");

    const rb = rollbackInstallation(proj, ok.operationId);
    assert.equal(rb.status, "partial");
    assert.equal(rb.conflicts.length, 1);
    assert.ok(fs.readFileSync(path.join(proj, firstChanged), "utf8").includes("# User edit"));
  });

  it("never installs blocked, unverified, or reference-only external resources", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "gov-app" }));
    });

    const planRef = planInstallation({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
      resourceIds: ["mobbin"],
    });
    assert.equal(planRef.requestedResources[0].mechanism, "reference-only");
    assert.equal(planRef.requestedResources[0].readyForApplication, false);

    const applyUnverified = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
      resourceIds: ["21st-dev"],
    });
    assert.equal(applyUnverified.status, "blocked");
  });

  it("restores deleted managed files after a mid-flight uninstall failure", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "uninstall-rollback" }));
    });
    const installed = applyInstallationPlan({
      frameworkRoot: REPO_ROOT, targetProject: proj, adapterTarget: "antigravity", task: "create",
    });
    assert.equal(installed.status, "succeeded");
    const state = loadInstallationState(proj).state;
    const original = new Map<string, string>();
    for (const resource of state.installedResources) {
      for (const rel of resource.installedPaths) {
        const abs = path.join(proj, rel);
        if (fs.existsSync(abs)) original.set(rel, fs.readFileSync(abs, "utf8"));
      }
    }
    const actions = planUninstall(proj).items.filter(
      (item) => item.actionType === "delete-managed-file" || item.actionType === "remove-managed-block"
    );
    const deleteIndex = actions.findIndex((item) => item.actionType === "delete-managed-file");
    assert.ok(deleteIndex >= 0 && deleteIndex < actions.length - 1);
    const result = applyUninstall(proj, {
      confirm: true,
      onBeforeFileChange: (index) => {
        if (index === deleteIndex + 1) throw new Error("injected failure after delete");
      },
    });
    assert.equal(result.status, "rolled_back");
    for (const [rel, content] of original) {
      assert.equal(fs.readFileSync(path.join(proj, rel), "utf8"), content);
    }
  });

  it("persists installed skill IDs and reports them as installed", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "skill-state" }));
    });
    const plan = planInstallation({
      frameworkRoot: REPO_ROOT, targetProject: proj, adapterTarget: "antigravity", task: "create",
    });
    const result = applyInstallationPlan({
      frameworkRoot: REPO_ROOT, targetProject: proj, adapterTarget: "antigravity", task: "create",
    });
    assert.equal(result.status, "succeeded");
    const state = loadInstallationState(proj).state;
    assert.ok(plan.selectedSkillIds.length > 0);
    assert.ok(plan.selectedSkillIds.every((id) => state.installedSkills.some((skill) => skill.id === id)));
    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const report = recommendSkills(profile, REPO_ROOT, "create");
    for (const id of plan.selectedSkillIds) {
      assert.equal(report.allCatalogSkills.find((skill) => skill.id === id)?.installed, true);
    }
  });

  it("uses the explicitly requested resource version for scoped approval matching", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "version-scope" }));
    });
    recordExplicitApproval({
      projectRoot: proj, planId: "v1", resourceId: "threejs", action: "install",
      version: "0.170.0", decision: "granted", evidenceSummary: "MIT",
    });
    const matching = planInstallation({
      frameworkRoot: REPO_ROOT, targetProject: proj, adapterTarget: "antigravity",
      resourceIds: ["threejs"], resourceVersions: { threejs: "0.170.0" },
    });
    assert.equal(matching.requestedResources[0].version, "0.170.0");
    assert.equal(matching.requestedResources[0].governance.gates.userApproval, "ALLOWED");
    const mismatch = planInstallation({
      frameworkRoot: REPO_ROOT, targetProject: proj, adapterTarget: "antigravity",
      resourceIds: ["threejs"], resourceVersions: { threejs: "0.171.0" },
    });
    assert.equal(mismatch.requestedResources[0].governance.gates.userApproval, "APPROVAL_REQUIRED");
  });


  it("reports recovery_required when verification fails and user changes prevent full rollback", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "verify-rollback" }));
    });
    let firstPath: string | null = null;
    const result = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: proj,
      adapterTarget: "antigravity",
      onBeforeFileWrite: (index, relativePath) => {
        if (index === 0) firstPath = relativePath;
        if (index === 1 && firstPath) {
          fs.appendFileSync(path.join(proj, firstPath), "\n# concurrent user edit\n");
        }
      },
    });
    assert.equal(result.status, "recovery_required");
    assert.equal(result.verificationPassed, false);
    assert.ok(result.errors.some((error) => error.includes("Refused to overwrite")));
    const state = loadInstallationState(proj).state;
    assert.equal(
      state.transactionJournal.find((entry) => entry.operationId === result.operationId)?.state,
      "RECOVERY_REQUIRED"
    );
    assert.ok(fs.readFileSync(path.join(proj, firstPath!), "utf8").includes("concurrent user edit"));
  });

  it("matches scoped approvals across symlink aliases while isolating versions, projects, and security review", (t) => {
    const realProj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "symlink-approval" }));
    });
    const otherProj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "other-proj" }));
    });
    const aliasParent = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-alias-"));
    const aliasProj = path.join(aliasParent, "proj-link");
    try {
      fs.symlinkSync(realProj, aliasProj, "dir");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EPERM" || code === "ENOTSUP") {
        t.skip(`Platform does not permit directory symlinks (${code}).`);
        return;
      }
      throw err;
    }

    // 1. Grant without manual security review -> userApproval matches across symlink, security gate stays REQUIRES_REVIEW
    recordExplicitApproval({
      projectRoot: aliasProj,
      planId: "sym-1",
      resourceId: "threejs",
      action: "install",
      version: "0.170.0",
      decision: "granted",
      evidenceSummary: "MIT",
    });
    const unreviewed = planInstallation({
      frameworkRoot: REPO_ROOT,
      targetProject: realProj,
      adapterTarget: "antigravity",
      resourceIds: ["threejs"],
      resourceVersions: { threejs: "0.170.0" },
    });
    assert.equal(unreviewed.requestedResources[0].governance.gates.userApproval, "ALLOWED");
    assert.equal(unreviewed.requestedResources[0].governance.gates.technicalSecurity, "REQUIRES_REVIEW");

    // 2. Grant with security-reviewed:manual via real path -> matches via symlink alias
    recordExplicitApproval({
      projectRoot: realProj,
      planId: "sym-2",
      resourceId: "threejs",
      action: "install",
      version: "0.170.0",
      decision: "granted",
      evidenceSummary: "MIT; security-reviewed:manual",
    });
    const matchedViaAlias = planInstallation({
      frameworkRoot: REPO_ROOT,
      targetProject: aliasProj,
      adapterTarget: "antigravity",
      resourceIds: ["threejs"],
      resourceVersions: { threejs: "0.170.0" },
    });
    assert.equal(matchedViaAlias.requestedResources[0].governance.gates.userApproval, "ALLOWED");
    assert.equal(matchedViaAlias.requestedResources[0].governance.gates.technicalSecurity, "ALLOWED");
    assert.equal(matchedViaAlias.requestedResources[0].governance.finalVerdict, "ALLOWED");

    // 3. Different version does not reuse approval
    const diffVersion = planInstallation({
      frameworkRoot: REPO_ROOT,
      targetProject: aliasProj,
      adapterTarget: "antigravity",
      resourceIds: ["threejs"],
      resourceVersions: { threejs: "0.171.0" },
    });
    assert.equal(diffVersion.requestedResources[0].governance.gates.userApproval, "APPROVAL_REQUIRED");

    // 4. Different project does not reuse approval
    const diffProject = planInstallation({
      frameworkRoot: REPO_ROOT,
      targetProject: otherProj,
      adapterTarget: "antigravity",
      resourceIds: ["threejs"],
      resourceVersions: { threejs: "0.170.0" },
    });
    assert.equal(diffProject.requestedResources[0].governance.gates.userApproval, "APPROVAL_REQUIRED");
  });

});
