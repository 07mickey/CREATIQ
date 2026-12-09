import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCanonicalCatalog, recommendSkills } from "../src/skills/index.js";
import {
  evaluateResourceGovernance,
  loadResourceCatalog,
  type ApprovalRecord,
} from "../src/resources/index.js";
import { generateExecutionPlan } from "../src/compiler/index.js";
import { inspectProject } from "../src/inspector/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const CLI_PATH = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");

function snapshotTree(dir: string): string[] {
  const entries: string[] = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      entries.push(`${item.name}/`);
      entries.push(...snapshotTree(full).map((sub) => `${item.name}/${sub}`));
    } else {
      const stat = fs.statSync(full);
      entries.push(`${item.name}:${stat.size}:${fs.readFileSync(full, "utf8")}`);
    }
  }
  return entries.sort();
}

describe("Phase 2C Preflight — Policy, Governance & CLI Read-Only Gate", () => {
  it("loads rule/responsible-creation as always_on and resolves rule/resource-governance", () => {
    const catalog = loadCanonicalCatalog(REPO_ROOT);
    const rule = catalog.get("rule/responsible-creation");
    assert.ok(rule);
    assert.equal(rule.alwaysOn, true);
    assert.ok(rule.requires.includes("rule/resource-governance"));

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-pre-"));
    fs.writeFileSync(path.join(tempDir, "package.json"), JSON.stringify({ name: "pre-app" }));
    const profile = inspectProject(tempDir, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const skillReport = recommendSkills(profile, REPO_ROOT, "create");

    const loaded = skillReport.recommendations.find(
      (r) => r.skillId === "rule/responsible-creation"
    );
    assert.ok(loaded);
    assert.ok(loaded.resolvedDependencies.includes("rule/resource-governance"));

    const plan = generateExecutionPlan(tempDir, {
      frameworkRoot: REPO_ROOT,
      task: "create",
      checkRuntime: false,
    });
    assert.ok(plan.policyEnforcement.alwaysOnRulesLoaded.includes("rule/responsible-creation"));
    assert.ok(plan.policyEnforcement.responsibleCreationRestrictions.length > 0);
    assert.ok(plan.policyEnforcement.lawfulAlternatives.length > 0);
  });

  it("enforces all 7 mandatory governance precedence and boundary invariants", () => {
    const catalog = loadResourceCatalog(REPO_ROOT);
    const reactBits = catalog.find((r) => r.id === "react-bits")!;
    const shadcn = catalog.find((r) => r.id === "shadcn-ui")!;
    const twentyOneDev = catalog.find((r) => r.id === "21st-dev")!;
    const mobbin = catalog.find((r) => r.id === "mobbin")!;
    const haikei = catalog.find((r) => r.id === "haikei")!;
    const threejs = catalog.find((r) => r.id === "threejs")!;

    const mkApproval = (
      resourceId: string,
      action: ApprovalRecord["action"],
      decision: ApprovalRecord["decision"] = "approved",
      version = "unversioned"
    ): ApprovalRecord => ({
      id: `apr_${resourceId}_${action}`,
      resourceId,
      action,
      version,
      targetProject: "/tmp/proj",
      environment: "local-dev",
      decision,
      decidedAt: "2026-12-09T00:00:00Z",
      conditions: [],
    });

    // 1. User approval cannot override legal prohibition
    assert.equal(
      evaluateResourceGovernance(reactBits, "redistribute", {
        targetProject: "/tmp/proj",
        approvals: [mkApproval("react-bits", "redistribute")],
        compatibleWithProject: true,
      }).finalVerdict,
      "DENIED"
    );

    // 2. User approval cannot override genuine technical-security failure
    const secFailed = evaluateResourceGovernance(shadcn, "install", {
      targetProject: "/tmp/proj",
      approvals: [mkApproval("shadcn-ui", "install")],
      compatibleWithProject: true,
      securityRisk: "FAILED",
      securityReason: "Malicious postinstall script detected.",
    });
    assert.equal(secFailed.finalVerdict, "DENIED");
    assert.equal(secFailed.gates.technicalSecurity, "DENIED");
    assert.equal(secFailed.restrictingGate, "technicalSecurity");

    // 3. Unknown licence cannot become allowed through user approval
    assert.equal(
      evaluateResourceGovernance(twentyOneDev, "reuse", {
        targetProject: "/tmp/proj",
        approvals: [mkApproval("21st-dev", "reuse")],
        compatibleWithProject: true,
      }).finalVerdict,
      "REQUIRES_REVIEW"
    );

    // 4. Permission to browse does not imply permission to download
    assert.equal(evaluateResourceGovernance(mobbin, "browse").finalVerdict, "REQUIRES_REVIEW");
    assert.equal(evaluateResourceGovernance(mobbin, "download").finalVerdict, "DENIED");

    // 5. Permission to reuse does not imply permission to redistribute
    assert.equal(
      evaluateResourceGovernance(haikei, "reuse", { compatibleWithProject: true, securityRisk: "NONE" }).finalVerdict,
      "ALLOWED"
    );
    assert.equal(
      evaluateResourceGovernance(haikei, "redistribute", { compatibleWithProject: true }).finalVerdict,
      "DENIED"
    );

    // 6. A denied action remains denied regardless of other approvals
    assert.equal(
      evaluateResourceGovernance(threejs, "install", {
        version: "0.170.0",
        targetProject: "/tmp/proj",
        approvals: [
          mkApproval("threejs", "reuse", "approved", "0.170.0"),
          mkApproval("threejs", "install", "rejected", "0.170.0"),
        ],
        compatibleWithProject: true,
      }).finalVerdict,
      "DENIED"
    );

    // 7. An approval for one resource version cannot authorize another version
    assert.equal(
      evaluateResourceGovernance(threejs, "install", {
        version: "0.171.0",
        targetProject: "/tmp/proj",
        approvals: [mkApproval("threejs", "install", "approved", "0.170.0")],
        compatibleWithProject: true,
        securityRisk: "NONE",
      }).finalVerdict,
      "APPROVAL_REQUIRED"
    );
  });

  it("verifies actual CLI `plan` execution is strictly read-only on a temp target project", () => {
    const tempProject = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-cli-ro-"));
    fs.writeFileSync(
      path.join(tempProject, "package.json"),
      JSON.stringify({ name: "cli-ro-app", dependencies: { react: "^19.0.0" } })
    );
    fs.writeFileSync(path.join(tempProject, "CLAUDE.md"), "# User CLAUDE.md\nDo not touch.\n");
    fs.mkdirSync(path.join(tempProject, "src"), { recursive: true });
    fs.writeFileSync(path.join(tempProject, "src", "App.tsx"), "import React from 'react';\n");

    const before = snapshotTree(tempProject);
    const res = spawnSync("node", [CLI_PATH, "plan", tempProject, "--task", "create", "--json"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    const after = snapshotTree(tempProject);

    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(res.stdout) as { mode: string; policyEnforcement: unknown };
    assert.equal(parsed.mode, "preview-only");
    assert.ok(parsed.policyEnforcement);
    assert.deepEqual(after, before);
    assert.equal(fs.existsSync(path.join(tempProject, ".creatiq")), false);
  });
});
