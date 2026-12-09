import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspectProject } from "../src/inspector/index.js";
import { recommendSkills } from "../src/skills/index.js";
import {
  evaluateResourceGovernance,
  evaluateResourcesForProject,
  loadResourceCatalog,
  type ApprovalRecord,
} from "../src/resources/index.js";
import { detectAdapters, formatExecutionPlan, generateExecutionPlan } from "../src/compiler/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempDir(setup: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-p2b-"));
  setup(dir);
  return dir;
}

describe("Phase 2B Intelligence, Governance & Planner", () => {
  it("handles unknown technologies and missing skills cleanly", () => {
    const dir = makeTempDir((root) => {
      fs.writeFileSync(path.join(root, "README.md"), "# Empty Python/Unknown Repo");
    });

    const profile = inspectProject(dir, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const report = recommendSkills(profile, REPO_ROOT, "general", ["skill/does-not-exist"]);

    const missing = report.recommendations.find((r) => r.skillId === "skill/does-not-exist")!;
    assert.equal(missing.available, false);
    assert.equal(missing.installed, "unknown");
    assert.equal(missing.activated, "unknown");
    assert.ok(report.warnings.some((w) => w.includes("skill/does-not-exist")));
  });

  it("identifies incompatible resources for a non-React project", () => {
    const dir = makeTempDir((root) => {
      fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "plain-node" }));
    });

    const profile = inspectProject(dir, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const reports = evaluateResourcesForProject(profile, REPO_ROOT);
    const shadcn = reports.find((r) => r.resource.id === "shadcn-ui")!;

    assert.equal(shadcn.compatible, false);
    assert.equal(shadcn.defaultActionEvaluation.compatibility, "INCOMPATIBLE");
    assert.equal(shadcn.defaultActionEvaluation.finalVerdict, "DENIED");
    assert.equal(shadcn.defaultActionEvaluation.gates.technicalSecurity, "REQUIRES_REVIEW");
  });

  it("enforces REQUIRES_REVIEW on unknown licenses even if user approval exists", () => {
    const catalog = loadResourceCatalog(REPO_ROOT);
    const twentyOneDev = catalog.find((r) => r.id === "21st-dev")!;

    const approval: ApprovalRecord = {
      id: "apr_1",
      resourceId: "21st-dev",
      action: "reuse",
      version: "unversioned",
      targetProject: "/tmp/app",
      environment: "local-dev",
      decision: "approved",
      decidedAt: "2026-12-09T00:00:00Z",
      conditions: [],
    };

    const verdict = evaluateResourceGovernance(twentyOneDev, "reuse", {
      targetProject: "/tmp/app",
      approvals: [approval],
      compatibleWithProject: true,
    });

    // User approval cannot override unknown/unverified legal status
    assert.equal(verdict.gates.legalPermission, "REQUIRES_REVIEW");
    assert.equal(verdict.finalVerdict, "REQUIRES_REVIEW");
  });

  it("denies prohibited actions (redistribute on React Bits / unDraw, reuse on Mobbin, user-rejected install)", () => {
    const catalog = loadResourceCatalog(REPO_ROOT);
    const reactBits = catalog.find((r) => r.id === "react-bits")!;
    const undraw = catalog.find((r) => r.id === "undraw")!;
    const mobbin = catalog.find((r) => r.id === "mobbin")!;
    const threejs = catalog.find((r) => r.id === "threejs")!;

    assert.equal(evaluateResourceGovernance(reactBits, "redistribute").finalVerdict, "DENIED");
    assert.equal(evaluateResourceGovernance(undraw, "redistribute").finalVerdict, "DENIED");
    assert.equal(evaluateResourceGovernance(mobbin, "reuse").finalVerdict, "DENIED");

    const rejected: ApprovalRecord = {
      id: "apr_rej",
      resourceId: "threejs",
      action: "install",
      version: "0.170.0",
      targetProject: "/tmp/app",
      environment: "local-dev",
      decision: "rejected",
      decidedAt: "2026-12-09T00:00:00Z",
      conditions: [],
    };

    const rejectedInstall = evaluateResourceGovernance(threejs, "install", {
      version: "0.170.0",
      targetProject: "/tmp/app",
      approvals: [rejected],
      compatibleWithProject: true,
    });
    assert.equal(rejectedInstall.finalVerdict, "DENIED");

    // Different version does not reuse an earlier approval
    const diffVersion = evaluateResourceGovernance(threejs, "install", {
      version: "0.171.0",
      targetProject: "/tmp/app",
      approvals: [rejected],
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(diffVersion.finalVerdict, "APPROVAL_REQUIRED");
  });

  it("detects adapter capability status without claiming unverified installation or activation", () => {
    const dir = makeTempDir((root) => {
      fs.writeFileSync(path.join(root, "CLAUDE.md"), "# Existing user instructions");
      fs.mkdirSync(path.join(root, ".agents", "skills"), { recursive: true });
    });

    const adapters = detectAdapters(dir);
    const claude = adapters.find((a) => a.target === "claude-code")!;
    const agy = adapters.find((a) => a.target === "antigravity")!;
    const agentsMd = adapters.find((a) => a.target === "agents-md")!;

    assert.equal(claude.projectConventionsDetected, true);
    assert.equal(claude.configurationStatus, "not_configured");
    assert.equal(claude.runtimeDetected, "unknown");
    assert.equal(claude.activationStatus, "unknown");
    assert.deepEqual(claude.existingFilesRequiringConfirmation, ["CLAUDE.md"]);

    assert.equal(agy.projectConventionsDetected, true);
    assert.equal(agy.configurationStatus, "not_configured");
    assert.equal(agentsMd.projectConventionsDetected, false);
  });

  it("generates preview-only execution plans surfacing incomplete scans and unresolved questions", () => {
    const dir = makeTempDir((root) => {
      fs.writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ dependencies: { react: "^19.0.0" } })
      );
      fs.writeFileSync(path.join(root, "yarn.lock"), "");
      fs.writeFileSync(path.join(root, ".pnp.cjs"), "// pnp");
      fs.writeFileSync(path.join(root, "AGENTS.md"), "# User AGENTS");
    });

    const plan = generateExecutionPlan(dir, {
      frameworkRoot: REPO_ROOT,
      task: "redesign",
      skipSourceScan: true,
      checkRuntime: false,
    });

    assert.equal(plan.mode, "preview-only");
    assert.ok(plan.conflictsAndWarnings.some((w) => w.includes("Yarn PnP")));
    assert.ok(plan.conflictsAndWarnings.some((w) => w.includes("incomplete/unknown")));
    assert.ok(plan.unresolvedQuestions.some((q) => q.includes("AGENTS.md")));

    const formatted = formatExecutionPlan(plan);
    assert.ok(formatted.includes("CREATIQ Execution Plan (preview-only)"));
  });
  it("requires an explicit security assessment for code/resource mutation actions", () => {
    const catalog = loadResourceCatalog(REPO_ROOT);
    const three = catalog.find((resource) => resource.id === "threejs")!;
    const unassessed = evaluateResourceGovernance(three, "install", {
      version: "0.170.0", targetProject: "/tmp/security", compatibleWithProject: true,
    });
    assert.equal(unassessed.gates.technicalSecurity, "REQUIRES_REVIEW");
    assert.equal(unassessed.finalVerdict, "REQUIRES_REVIEW");
    const manuallyReviewed = evaluateResourceGovernance(three, "install", {
      version: "0.170.0", targetProject: "/tmp/security", compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(manuallyReviewed.gates.technicalSecurity, "ALLOWED");
  });

});
