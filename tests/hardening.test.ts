import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCanonicalCatalog, resolveSkillDependencies } from "../src/skills/index.js";
import {
  ALL_RESOURCE_ACTIONS,
  evaluateAllResourceActions,
  evaluateResourceGovernance,
  loadResourceCatalog,
  type ApprovalRecord,
} from "../src/resources/index.js";
import { detectAdapters, generateExecutionPlan } from "../src/compiler/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempDir(setup: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-hard-"));
  setup(dir);
  return dir;
}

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

describe("Phase 2B.1 Hardening — Skills, Governance, Adapters, Safety", () => {
  it("handles circular skill dependencies and multi-hop dependency chains safely", () => {
    const fw = makeTempDir((root) => {
      fs.mkdirSync(path.join(root, "core", "skills", "a"), { recursive: true });
      fs.mkdirSync(path.join(root, "core", "skills", "b"), { recursive: true });
      fs.mkdirSync(path.join(root, "core", "rules"), { recursive: true });
      fs.mkdirSync(path.join(root, "workflows"), { recursive: true });

      fs.writeFileSync(
        path.join(root, "core", "skills", "a", "SKILL.md"),
        "---\nid: skill/a\nkind: skill\nversion: 0.1.0\ntitle: A\ndescription: A\nrequires:\n  - skill/b\n  - skill/missing\nreferences:\n  - core/references/missing.md\n---\n# A"
      );
      fs.writeFileSync(
        path.join(root, "core", "skills", "b", "SKILL.md"),
        "---\nid: skill/b\nkind: skill\nversion: 0.1.0\ntitle: B\ndescription: B\nrequires:\n  - skill/a\n---\n# B"
      );
    });

    const catalog = loadCanonicalCatalog(fw);
    const res = resolveSkillDependencies("skill/a", catalog, fw);
    assert.deepEqual(res.resolvedDependencies, ["skill/b"]);
    assert.deepEqual(res.missingDependencies, ["skill/missing"]);
    assert.deepEqual(res.missingReferences, ["core/references/missing.md"]);
  });

  it("evaluates all 8 resource actions independently and enforces conflicting-gate rules", () => {
    const catalog = loadResourceCatalog(REPO_ROOT);
    const shadcn = catalog.find((r) => r.id === "shadcn-ui")!;
    const reactBits = catalog.find((r) => r.id === "react-bits")!;

    const allShadcn = evaluateAllResourceActions(shadcn, {
      targetProject: "/tmp/non-react",
      compatibleWithProject: false,
    });
    assert.equal(Object.keys(allShadcn).length, ALL_RESOURCE_ACTIONS.length);
    assert.equal(allShadcn.browse.finalVerdict, "ALLOWED");
    assert.equal(allShadcn.reference.finalVerdict, "ALLOWED");
    assert.equal(allShadcn.install.finalVerdict, "DENIED");
    assert.equal(allShadcn.install.compatibility, "INCOMPATIBLE");
    assert.equal(allShadcn.install.restrictingGate, "compatibility");
    assert.equal(allShadcn.install.gates.technicalSecurity, "REQUIRES_REVIEW");

    // User approval must NOT override failed technicalSecurity or prohibited legalPermission
    const bogusApproval: ApprovalRecord = {
      id: "apr_override_attempt",
      resourceId: "react-bits",
      action: "redistribute",
      version: "unversioned",
      targetProject: "/tmp/app",
      environment: "local-dev",
      decision: "approved",
      decidedAt: "2026-12-09T00:00:00Z",
      conditions: [],
    };
    const redistVerdict = evaluateResourceGovernance(reactBits, "redistribute", {
      targetProject: "/tmp/app",
      approvals: [bogusApproval],
      compatibleWithProject: true,
    });
    assert.equal(redistVerdict.finalVerdict, "DENIED");
    assert.equal(redistVerdict.restrictingGate, "legalPermission");
    assert.ok(redistVerdict.requiredNextStep);
  });

  it("distinguishes invalid adapter configuration and multiple conventions without inferring runtime", () => {
    const dir = makeTempDir((root) => {
      fs.writeFileSync(path.join(root, "CLAUDE.md"), "<!-- CREATIQ:START -->\nunclosed");
      fs.writeFileSync(path.join(root, "AGENTS.md"), "# User AGENTS");
      fs.mkdirSync(path.join(root, ".agents", "rules"), { recursive: true });
      fs.writeFileSync(path.join(root, ".agents", "rules", "creatiq-bad.md"), "no frontmatter");
    });

    const adapters = detectAdapters(dir);
    const claude = adapters.find((a) => a.target === "claude-code")!;
    const agy = adapters.find((a) => a.target === "antigravity")!;
    const agentsMd = adapters.find((a) => a.target === "agents-md")!;

    assert.equal(claude.configurationStatus, "invalid");
    assert.equal(claude.runtimeDetected, "unknown");
    assert.equal(agy.configurationStatus, "invalid");
    assert.equal(agy.runtimeDetected, "unknown");
    assert.equal(agentsMd.projectConventionsDetected, true);
    assert.equal(agentsMd.configurationStatus, "not_configured");
  });

  it("guarantees preview-only planning makes zero filesystem changes to the target repository", () => {
    const targetDir = makeTempDir((root) => {
      fs.writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ name: "safe-app", dependencies: { react: "^19.0.0" } })
      );
      fs.writeFileSync(path.join(root, "CLAUDE.md"), "# Original CLAUDE");
      fs.mkdirSync(path.join(root, "src"), { recursive: true });
      fs.writeFileSync(path.join(root, "src", "index.ts"), "import 'react';\n");
    });

    const before = snapshotTree(targetDir);
    const plan = generateExecutionPlan(targetDir, {
      frameworkRoot: REPO_ROOT,
      task: "create",
      checkRuntime: false,
    });
    const after = snapshotTree(targetDir);

    assert.equal(plan.mode, "preview-only");
    assert.deepEqual(after, before);
    assert.equal(fs.existsSync(path.join(targetDir, ".creatiq")), false);
  });
});
