import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyInstallationPlan, applyUninstall, planUninstall } from "../src/installer/index.js";
import { loadCanonicalCatalog } from "../src/skills/index.js";
import { validateFrameworkRoot } from "../src/validator/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempProject(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-p4-"));
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "p4-fixture", dependencies: { react: "^19.0.0" } })
  );
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(
    path.join(dir, "src", "App.tsx"),
    'import React from "react"; export function App() { return <main />; }'
  );
  if (setup) setup(dir);
  return dir;
}

describe("Phase 4 — Context Efficiency, Adapter Lifecycle & Provenance Validation", () => {
  it("keeps essential safety rules always-on and specialist skills on-demand", () => {
    const catalog = loadCanonicalCatalog(REPO_ROOT);
    const requiredAlwaysOn = [
      "rule/anti-slop-design",
      "rule/context-first",
      "rule/honest-verification",
      "rule/preservation-safety",
      "rule/resource-governance",
      "rule/responsible-creation",
    ];
    for (const id of requiredAlwaysOn) {
      const mod = catalog.get(id);
      assert.ok(mod, `Missing canonical rule ${id}`);
      assert.equal(mod.alwaysOn, true, `Expected ${id} to be alwaysOn`);
    }
    for (const mod of catalog.values()) {
      if (mod.kind === "skill") {
        assert.equal(mod.alwaysOn, false, `Skill ${mod.id} must remain on-demand`);
      }
    }
  });

  it("supports full install, idempotence, preservation, and uninstall for claude-code and agents-md", () => {
    for (const target of ["claude-code", "agents-md"] as const) {
      const proj = makeTempProject((dir) => {
        if (target === "claude-code") {
          fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Existing Project Notes\nKeep this.\n");
        } else {
          fs.writeFileSync(path.join(dir, "AGENTS.md"), "# User Agent Notes\nKeep this.\n");
        }
      });

      const first = applyInstallationPlan({
        targetProject: proj,
        frameworkRoot: REPO_ROOT,
        adapterTarget: target,
        confirmMerge: true,
      });
      assert.equal(first.status, "succeeded");
      assert.equal(first.changedFiles.length > 0, true);

      // Idempotent second run changes 0 files
      const second = applyInstallationPlan({
        targetProject: proj,
        frameworkRoot: REPO_ROOT,
        adapterTarget: target,
        confirmMerge: true,
      });
      assert.equal(second.status, "succeeded");
      assert.equal(second.changedFiles.length, 0);

      // Uninstall removes managed content while preserving user-authored notes
      const unPlan = planUninstall(proj);
      assert.equal(unPlan.readyToApply, true);
      const unRes = applyUninstall(proj, { confirm: true });
      assert.equal(unRes.status, "succeeded");

      const preservedFile = target === "claude-code" ? "CLAUDE.md" : "AGENTS.md";
      const remaining = fs.readFileSync(path.join(proj, preservedFile), "utf8");
      assert.match(remaining, /Keep this\./);
      assert.doesNotMatch(remaining, /BEGIN CREATIQ MANAGED BLOCK/);
    }
  });

  it("catches inconsistent resource provenance (verified without date/license, unverified opt-out)", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-val-p4-"));
    for (const sub of [
      "core/rules",
      "core/skills",
      "core/references",
      "workflows",
      "catalog/technologies",
      "catalog/resources/component-libraries",
    ]) {
      fs.mkdirSync(path.join(tmpRoot, sub), { recursive: true });
    }
    fs.writeFileSync(
      path.join(tmpRoot, "catalog/resources/component-libraries/bad-verified.yaml"),
      `id: bad-verified
name: Bad Verified
category: component-libraries
subcategory: ui
capability_class: npm-package
official_url: https://example.com
docs_url: https://example.com/docs
verification_status: verified
last_verified: null
access_methods:
  public_docs: true
licensing:
  type: unknown
  verification_note: ""
pricing_and_account:
  free_tier: true
requirements:
  install_approval_required: true
quality_notes:
  accessibility: ok
`
    );
    fs.writeFileSync(
      path.join(tmpRoot, "catalog/resources/component-libraries/bad-unverified.yaml"),
      `id: bad-unverified
name: Bad Unverified
category: component-libraries
subcategory: ui
capability_class: npm-package
official_url: https://example.com
docs_url: https://example.com/docs
verification_status: unverified
last_verified: null
access_methods:
  public_docs: unknown
licensing:
  type: unknown
  verification_note: ""
pricing_and_account:
  free_tier: unknown
requirements:
  install_approval_required: false
quality_notes:
  accessibility: unknown
`
    );

    const res = validateFrameworkRoot(tmpRoot);
    assert.equal(res.valid, false);
    assert.ok(res.issues.some((i) => i.message.includes("last_verified")));
    assert.ok(res.issues.some((i) => i.message.includes('licensing.type')));
    assert.ok(res.issues.some((i) => i.message.includes("install_approval_required")));
  });
});
