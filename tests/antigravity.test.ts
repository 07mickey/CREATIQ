import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  antigravityEmitter,
  MAX_RULE_CHARS_WARNING,
  validateAntigravityWorkspace,
} from "../src/adapters/index.js";
import { applyInstallationPlan, rollbackInstallation } from "../src/installer/index.js";
import type { CanonicalModule } from "../src/skills/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempDir(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-agy-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 3A — Antigravity Native Integration", () => {
  it("emits valid .agents/rules and .agents/skills with bundled references and passes static conformance", () => {
    const fixture = makeTempDir((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "agy-fixture", dependencies: { react: "^19.0.0" } })
      );
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(path.join(dir, "src", "App.tsx"), "import React from 'react';\n");
    });

    const res = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: fixture,
      adapterTarget: "antigravity",
      task: "create",
    });
    assert.equal(res.status, "succeeded", res.errors.join("; "));

    // Static conformance check on emitted workspace
    const conf = validateAntigravityWorkspace(fixture);
    assert.equal(conf.valid, true, conf.errors.join("\n"));
    assert.ok(conf.ruleFilesChecked >= 6);
    assert.ok(conf.skillFilesChecked >= 5);
    assert.ok(conf.linksChecked > 0);

    // Ensure references were bundled inside skill directories (not broken ../../ paths)
    const artDirSkill = fs.readFileSync(
      path.join(fixture, ".agents", "skills", "creatiq-design-art-direction", "SKILL.md"),
      "utf8"
    );
    assert.ok(artDirSkill.includes("./references/generic-ai-antipatterns.md"));
    assert.ok(artDirSkill.includes("<!-- creatiq-source: design/art-direction"));
    assert.equal(
      fs.existsSync(
        path.join(
          fixture,
          ".agents",
          "skills",
          "creatiq-design-art-direction",
          "references",
          "generic-ai-antipatterns.md"
        )
      ),
      true
    );

    // Antigravity adapter must not unnecessarily create AGENTS.md or GEMINI.md
    assert.equal(fs.existsSync(path.join(fixture, "AGENTS.md")), false);
    assert.equal(fs.existsSync(path.join(fixture, "GEMINI.md")), false);
  });

  it("maps always_on, model_decision, glob, manual triggers and emits size warnings", () => {
    const fw = makeTempDir((root) => {
      fs.mkdirSync(path.join(root, "core", "rules"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "core", "rules", "glob-rule.md"),
        [
          "---",
          "id: rule/ts-glob",
          "kind: rule",
          "version: 0.1.0",
          "title: TS Glob Rule",
          "description: TypeScript file rule",
          "adapters:",
          "  antigravity:",
          "    activation: glob",
          '    globs: "*.ts, *.tsx"',
          "---",
          "# TS Rule",
          "x".repeat(MAX_RULE_CHARS_WARNING + 100),
        ].join("\n")
      );
      fs.writeFileSync(
        path.join(root, "core", "rules", "bad-trigger.md"),
        "---\nid: rule/bad\nkind: rule\nversion: 0.1.0\ntitle: Bad\ndescription: Bad\nadapters:\n  antigravity:\n    activation: invalid_trigger\n---\n# Bad"
      );
    });

    const globMod: CanonicalModule = {
      id: "rule/ts-glob",
      kind: "rule",
      version: "0.1.0",
      title: "TS Glob Rule",
      description: "TypeScript file rule",
      triggers: [],
      alwaysOn: false,
      phases: [],
      requires: [],
      references: [],
      filePath: "core/rules/glob-rule.md",
    };

    const emitted = antigravityEmitter.emit(fw, [globMod]);
    assert.equal(emitted.emissions.length, 1);
    assert.ok(emitted.emissions[0].content.includes("trigger: glob"));
    assert.ok(emitted.emissions[0].content.includes('globs: "*.ts, *.tsx"'));
    assert.ok((emitted.warnings ?? []).some((w) => w.includes("exceeds")));

    const badMod: CanonicalModule = {
      ...globMod,
      id: "rule/bad",
      filePath: "core/rules/bad-trigger.md",
    };
    assert.throws(() => antigravityEmitter.emit(fw, [badMod]), /Unsupported Antigravity rule trigger/);
  });

  it("detects invalid static conformance (nested rule dirs, bad skill names, broken links)", () => {
    const badWs = makeTempDir((dir) => {
      fs.mkdirSync(path.join(dir, ".agents", "rules", "nested"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".agents", "rules", "bad.md"),
        "---\ntrigger: bogus\n---\n# Bad"
      );
      fs.mkdirSync(path.join(dir, ".agents", "skills", "Bad_Skill"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".agents", "skills", "Bad_Skill", "SKILL.md"),
        "---\nname: wrong-name\ndescription: ''\n---\nSee [Missing](./missing.md)"
      );
    });

    const conf = validateAntigravityWorkspace(badWs);
    assert.equal(conf.valid, false);
    assert.ok(conf.errors.some((e) => e.includes("Unsupported nested directory")));
    assert.ok(conf.errors.some((e) => e.includes('Invalid trigger "bogus"')));
    assert.ok(conf.errors.some((e) => e.includes("Invalid skill name")));
    assert.ok(conf.errors.some((e) => e.includes("Invalid skill description")));
    assert.ok(conf.errors.some((e) => e.includes("Broken relative link")));
  });

  it("preserves existing user .agents rules and skills across install, idempotency, and rollback", () => {
    const ws = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "preserve-agy" }));
      fs.mkdirSync(path.join(dir, ".agents", "rules"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".agents", "rules", "user-style.md"),
        "---\ntrigger: always_on\n---\n# User Custom Rule\n"
      );
      fs.mkdirSync(path.join(dir, ".agents", "skills", "user-deploy"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".agents", "skills", "user-deploy", "SKILL.md"),
        "---\nname: user-deploy\ndescription: User deploy skill\n---\n# Deploy\n"
      );
    });

    const first = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "antigravity",
      task: "create",
    });
    assert.equal(first.status, "succeeded");
    assert.equal(
      fs.readFileSync(path.join(ws, ".agents", "rules", "user-style.md"), "utf8"),
      "---\ntrigger: always_on\n---\n# User Custom Rule\n"
    );

    // Idempotent second run
    const second = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "antigravity",
      task: "create",
    });
    assert.equal(second.changedFiles.length, 0);

    // Rollback preserves user customizations
    const rb = rollbackInstallation(ws, first.operationId);
    assert.equal(rb.status, "rolled_back");
    assert.equal(
      fs.readFileSync(path.join(ws, ".agents", "rules", "user-style.md"), "utf8"),
      "---\ntrigger: always_on\n---\n# User Custom Rule\n"
    );
    assert.equal(
      fs.existsSync(path.join(ws, ".agents", "skills", "user-deploy", "SKILL.md")),
      true
    );
  });
});
