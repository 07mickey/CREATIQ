import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateFrameworkRoot } from "../src/validator/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempFramework(setup: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-val-"));
  fs.mkdirSync(path.join(dir, "core", "rules"), { recursive: true });
  fs.mkdirSync(path.join(dir, "core", "skills"), { recursive: true });
  fs.mkdirSync(path.join(dir, "workflows"), { recursive: true });
  fs.mkdirSync(path.join(dir, "catalog", "technologies"), { recursive: true });
  fs.mkdirSync(path.join(dir, "catalog", "resources", "motion"), { recursive: true });
  setup(dir);
  return dir;
}

describe("validateFrameworkRoot", () => {
  it("validates the live CREATIQ repository with zero issues", () => {
    const result = validateFrameworkRoot(REPO_ROOT);
    assert.equal(result.valid, true, JSON.stringify(result.issues, null, 2));
    assert.ok(result.filesChecked >= 45);
    assert.ok(result.linksChecked >= 50);
  });

  it("detects malformed YAML in frontmatter and catalog descriptors", () => {
    const dir = makeTempFramework((root) => {
      fs.writeFileSync(
        path.join(root, "core", "rules", "bad.md"),
        "---\nid: rule/bad\ntitle: [unclosed\n---\n# Bad"
      );
      fs.writeFileSync(
        path.join(root, "catalog", "technologies", "bad.yaml"),
        "id: bad\nname: [broken: yaml: here"
      );
    });

    const result = validateFrameworkRoot(dir);
    assert.equal(result.valid, false);
    const malformed = result.issues.filter((i) => i.code === "MALFORMED_YAML");
    assert.equal(malformed.length, 2);
  });

  it("detects invalid descriptors with missing fields or invalid enums", () => {
    const dir = makeTempFramework((root) => {
      fs.writeFileSync(
        path.join(root, "core", "rules", "invalid.md"),
        "---\nid: rule/invalid\nkind: invalid_kind\nversion: 0.1.0\ntitle: Invalid\n---\n# Body"
      );
      fs.writeFileSync(
        path.join(root, "catalog", "resources", "motion", "bad-res.yaml"),
        "id: bad-res\nname: Bad\ncategory: unknown-cat\nsubcategory: sub\ncapability_class: npm-package\nofficial_url: https://example.com\ndocs_url: https://example.com\nverification_status: bogus\n"
      );
    });

    const result = validateFrameworkRoot(dir);
    assert.equal(result.valid, false);
    const invalid = result.issues.filter((i) => i.code === "INVALID_DESCRIPTOR");
    assert.ok(invalid.length >= 4);
  });

  it("detects duplicate identifiers across modules, technologies, and resources", () => {
    const dir = makeTempFramework((root) => {
      const ruleA =
        "---\nid: rule/dup\nkind: rule\nversion: 0.1.0\ntitle: A\ndescription: A\n---\n# A";
      fs.writeFileSync(path.join(root, "core", "rules", "a.md"), ruleA);
      fs.writeFileSync(path.join(root, "core", "rules", "b.md"), ruleA);

      const tech =
        "id: react\nname: React\ncategory: ui\ndetection: {}\nrecommended_skills: []\n";
      fs.writeFileSync(path.join(root, "catalog", "technologies", "r1.yaml"), tech);
      fs.writeFileSync(path.join(root, "catalog", "technologies", "r2.yaml"), tech);
    });

    const result = validateFrameworkRoot(dir);
    assert.equal(result.valid, false);
    const dups = result.issues.filter((i) => i.code === "DUPLICATE_ID");
    assert.equal(dups.length, 2);
  });

  it("detects broken module references and broken Markdown links", () => {
    const dir = makeTempFramework((root) => {
      fs.writeFileSync(
        path.join(root, "core", "rules", "ref.md"),
        [
          "---",
          "id: rule/ref",
          "kind: rule",
          "version: 0.1.0",
          "title: Ref",
          "description: Ref",
          "requires:",
          "  - rule/does-not-exist",
          "references:",
          "  - core/references/missing.md",
          "---",
          "See [Missing](./missing-file.md).",
        ].join("\n")
      );
    });

    const result = validateFrameworkRoot(dir);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((i) => i.code === "BROKEN_REFERENCE"));
    assert.ok(result.issues.some((i) => i.code === "BROKEN_LINK"));
  });
});
