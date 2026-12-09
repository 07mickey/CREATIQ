import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  claudeCodeEmitter,
  validateClaudeCodeWorkspace,
} from "../src/adapters/index.js";
import { applyInstallationPlan, rollbackInstallation } from "../src/installer/index.js";
import type { CanonicalModule } from "../src/skills/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempDir(setup?: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-cc-"));
  if (setup) setup(dir);
  return dir;
}

describe("Phase 3B — Claude Code Native Integration", () => {
  it("installs .claude/rules, .claude/skills with references, and concise CLAUDE.md index", () => {
    const fixture = makeTempDir((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "cc-fixture", dependencies: { react: "^19.0.0" } })
      );
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(path.join(dir, "src", "App.tsx"), "import React from 'react';\n");
    });

    const res = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: fixture,
      adapterTarget: "claude-code",
      task: "create",
    });
    assert.equal(res.status, "succeeded", res.errors.join("; "));

    const conf = validateClaudeCodeWorkspace(fixture);
    assert.equal(conf.valid, true, conf.errors.join("\n"));
    assert.ok(conf.ruleFilesChecked >= 6);
    assert.ok(conf.skillFilesChecked >= 5);
    assert.ok(conf.linksChecked > 0);

    // Concise CLAUDE.md index (must not duplicate full rule bodies)
    const claudeMd = fs.readFileSync(path.join(fixture, "CLAUDE.md"), "utf8");
    assert.ok(claudeMd.includes("<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->"));
    assert.ok(claudeMd.includes(".claude/rules/creatiq-"));
    assert.equal(claudeMd.includes("Never bypass authentication"), false);

    // Bundled reference inside skill directory
    const artDirSkill = fs.readFileSync(
      path.join(fixture, ".claude", "skills", "creatiq-design-art-direction", "SKILL.md"),
      "utf8"
    );
    assert.ok(artDirSkill.includes("./references/generic-ai-antipatterns.md"));
    assert.ok(artDirSkill.includes("<!-- creatiq-source: design/art-direction"));

    // Must not create .claude/settings.json or AGENTS.md
    assert.equal(fs.existsSync(path.join(fixture, ".claude", "settings.json")), false);
    assert.equal(fs.existsSync(path.join(fixture, "AGENTS.md")), false);
  });

  it("supports path-scoped rules (paths) and disable-model-invocation skills, rejecting invalid metadata", () => {
    const fw = makeTempDir((root) => {
      fs.mkdirSync(path.join(root, "core", "rules"), { recursive: true });
      fs.mkdirSync(path.join(root, "core", "skills", "deploy-ui"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "core", "rules", "tsx-only.md"),
        [
          "---",
          "id: rule/tsx-only",
          "kind: rule",
          "version: 0.1.0",
          "title: TSX Only",
          "description: TSX rule",
          "adapters:",
          "  claude_code:",
          "    paths:",
          '      - "src/**/*.tsx"',
          "---",
          "# TSX Rule",
        ].join("\n")
      );
      fs.writeFileSync(
        path.join(root, "core", "skills", "deploy-ui", "SKILL.md"),
        [
          "---",
          "id: skill/deploy-ui",
          "kind: skill",
          "version: 0.1.0",
          "title: Deploy UI",
          "description: Manual deploy procedure",
          "adapters:",
          "  claude_code:",
          "    disable_model_invocation: true",
          "---",
          "# Deploy",
        ].join("\n")
      );
      fs.writeFileSync(
        path.join(root, "core", "rules", "bad-paths.md"),
        "---\nid: rule/bad-paths\nkind: rule\nversion: 0.1.0\ntitle: Bad\ndescription: Bad\nadapters:\n  claude_code:\n    paths: []\n---\n# Bad"
      );
    });

    const ruleMod: CanonicalModule = {
      id: "rule/tsx-only",
      kind: "rule",
      version: "0.1.0",
      title: "TSX Only",
      description: "TSX rule",
      triggers: [],
      alwaysOn: false,
      phases: [],
      requires: [],
      references: [],
      filePath: "core/rules/tsx-only.md",
    };
    const skillMod: CanonicalModule = {
      id: "skill/deploy-ui",
      kind: "skill",
      version: "0.1.0",
      title: "Deploy UI",
      description: "Manual deploy procedure",
      triggers: [],
      alwaysOn: false,
      phases: [],
      requires: [],
      references: [],
      filePath: "core/skills/deploy-ui/SKILL.md",
    };

    const emitted = claudeCodeEmitter.emit(fw, [ruleMod, skillMod]);
    const ruleEmit = emitted.emissions.find((e) => e.relativePath.includes("tsx-only"))!;
    const skillEmit = emitted.emissions.find((e) => e.relativePath.includes("deploy-ui"))!;
    assert.ok(ruleEmit.content.includes("paths:\n  - \"src/**/*.tsx\""));
    assert.ok(skillEmit.content.includes("disable-model-invocation: true"));

    const badRule: CanonicalModule = {
      ...ruleMod,
      id: "rule/bad-paths",
      filePath: "core/rules/bad-paths.md",
    };
    assert.throws(() => claudeCodeEmitter.emit(fw, [badRule]), /Invalid Claude Code "paths"/);
  });

  it("detects invalid Claude Code workspace metadata and broken links", () => {
    const badWs = makeTempDir((dir) => {
      fs.mkdirSync(path.join(dir, ".claude", "rules"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".claude", "rules", "bad.md"),
        "---\npaths: []\n---\n# Bad"
      );
      fs.mkdirSync(path.join(dir, ".claude", "skills", "Bad_Name"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".claude", "skills", "Bad_Name", "SKILL.md"),
        "---\nname: wrong\ndescription: ''\ndisable-model-invocation: 'yes'\n---\nSee [Missing](./nope.md)"
      );
    });

    const conf = validateClaudeCodeWorkspace(badWs);
    assert.equal(conf.valid, false);
    assert.ok(conf.errors.some((e) => e.includes('Invalid "paths" frontmatter')));
    assert.ok(conf.errors.some((e) => e.includes("Invalid skill name")));
    assert.ok(conf.errors.some((e) => e.includes("Invalid skill description")));
    assert.ok(conf.errors.some((e) => e.includes('Invalid "disable-model-invocation"')));
    assert.ok(conf.errors.some((e) => e.includes("Broken relative link")));
  });

  it("preserves existing .claude rules, skills, and CLAUDE.md across install, idempotency, and rollback", () => {
    const ws = makeTempDir((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "preserve-cc" }));
      fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# User CLAUDE\nKeep this.\n");
      fs.mkdirSync(path.join(dir, ".claude", "rules"), { recursive: true });
      fs.writeFileSync(path.join(dir, ".claude", "rules", "team.md"), "# Team Rule\n");
      fs.mkdirSync(path.join(dir, ".claude", "skills", "team-skill"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, ".claude", "skills", "team-skill", "SKILL.md"),
        "---\nname: team-skill\ndescription: Team skill\n---\n# Team\n"
      );
    });

    const first = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "claude-code",
      task: "create",
      confirmMerge: true,
    });
    assert.equal(first.status, "succeeded");
    assert.equal(fs.readFileSync(path.join(ws, ".claude", "rules", "team.md"), "utf8"), "# Team Rule\n");

    const second = applyInstallationPlan({
      frameworkRoot: REPO_ROOT,
      targetProject: ws,
      adapterTarget: "claude-code",
      task: "create",
      confirmMerge: true,
    });
    assert.equal(second.changedFiles.length, 0);

    const rb = rollbackInstallation(ws, first.operationId);
    assert.equal(rb.status, "rolled_back");
    assert.equal(fs.readFileSync(path.join(ws, "CLAUDE.md"), "utf8"), "# User CLAUDE\nKeep this.\n");
    assert.equal(fs.existsSync(path.join(ws, ".claude", "rules", "team.md")), true);
    assert.equal(fs.existsSync(path.join(ws, ".claude", "skills", "team-skill", "SKILL.md")), true);
  });
});
