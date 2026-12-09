import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { formatInspectionReport, inspectProject } from "../src/inspector/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempProject(setup: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-insp-"));
  setup(dir);
  return dir;
}

describe("inspectProject", () => {
  it("detects npm layout, installed dependency, active source usage, and separate skill states", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({
          name: "npm-app",
          dependencies: { react: "^19.0.0", three: "^0.170.0" },
        })
      );
      fs.writeFileSync(path.join(dir, "package-lock.json"), "{}");
      fs.mkdirSync(path.join(dir, "node_modules", "react"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "node_modules", "react", "package.json"),
        JSON.stringify({ name: "react", version: "19.0.0" })
      );
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "src", "App.tsx"),
        "import React from 'react';\nexport const App = () => null;\n"
      );
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });

    assert.equal(profile.packageManagerLayout, "npm");

    const reactTech = profile.technologies.find((t) => t.id === "react")!;
    assert.equal(reactTech.technologyDeclared, "declared_in_manifest");
    assert.equal(reactTech.dependencyInstalled, "installed");
    assert.equal(reactTech.installedVersion, "19.0.0");
    assert.equal(reactTech.sourceUsageDetected, "USAGE_DETECTED");
    assert.deepEqual(reactTech.matchedFiles, [path.join("src", "App.tsx")]);
    assert.equal(reactTech.recommendedSkills[0].skillAvailable, "catalog_available");
    assert.equal(reactTech.recommendedSkills[0].skillInstalled, "not_installed");
    assert.equal(reactTech.recommendedSkills[0].skillActivated, "unknown");

    // Declared in package.json, missing from node_modules
    const threeTech = profile.technologies.find((t) => t.id === "threejs")!;
    assert.equal(threeTech.technologyDeclared, "declared_in_manifest");
    assert.equal(threeTech.dependencyInstalled, "not_installed");
    assert.equal(threeTech.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");

    const report = formatInspectionReport(profile);
    assert.ok(report.includes("Package Manager Layout: npm"));
    assert.ok(report.includes("Three.js (threejs)"));
  });

  it("detects pnpm virtual store layout", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ dependencies: { animejs: "^3.2.2" } })
      );
      fs.writeFileSync(path.join(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      fs.mkdirSync(path.join(dir, "node_modules", ".pnpm", "animejs@3.2.2"), {
        recursive: true,
      });
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });

    assert.equal(profile.packageManagerLayout, "pnpm");
    const animeTech = profile.technologies.find((t) => t.id === "animejs")!;
    assert.equal(animeTech.technologyDeclared, "declared_in_manifest");
    assert.equal(animeTech.dependencyInstalled, "installed");
    assert.equal(animeTech.installedVersion, "3.2.2");
  });

  it("detects Yarn node_modules and distinguishes lockfile-only from installed", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "yarn-app" }));
      fs.writeFileSync(path.join(dir, "yarn.lock"), '"react@^18.0.0":\n  version "18.2.0"\n');
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });

    assert.equal(profile.packageManagerLayout, "yarn-node-modules");
    const reactTech = profile.technologies.find((t) => t.id === "react")!;
    assert.equal(reactTech.technologyDeclared, "declared_in_lockfile");
    assert.equal(reactTech.dependencyInstalled, "not_installed");
  });

  it("detects Yarn PnP and reports dependencyInstalled as unknown rather than missing", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ dependencies: { react: "^18.3.1" } })
      );
      fs.writeFileSync(path.join(dir, "yarn.lock"), "");
      fs.writeFileSync(path.join(dir, ".pnp.cjs"), "// pnp");
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });

    assert.equal(profile.packageManagerLayout, "yarn-pnp");
    assert.equal(profile.hasYarnPnp, true);
    const reactTech = profile.technologies.find((t) => t.id === "react")!;
    assert.equal(reactTech.technologyDeclared, "declared_in_manifest");
    assert.equal(reactTech.dependencyInstalled, "unknown");
  });

  it("reports USAGE_UNKNOWN_OR_INCOMPLETE when source scan is skipped or truncated", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "partial" }));
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(path.join(dir, "src", "a.ts"), "export const a = 1;");
      fs.writeFileSync(path.join(dir, "src", "b.ts"), "export const b = 2;");
    });

    const skipped = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      skipSourceScan: true,
      checkRuntime: false,
    });
    const reactSkipped = skipped.technologies.find((t) => t.id === "react")!;
    assert.equal(reactSkipped.sourceUsageDetected, "USAGE_UNKNOWN_OR_INCOMPLETE");

    const truncated = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      maxSourceFiles: 1,
      checkRuntime: false,
    });
    const reactTruncated = truncated.technologies.find((t) => t.id === "react")!;
    assert.equal(reactTruncated.sourceUsageDetected, "USAGE_UNKNOWN_OR_INCOMPLETE");
  });

  it("ignores imports inside string literals and comments (React false-positive regression)", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "no-react" }));
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "src", "fixture.ts"),
        [
          "// import React from 'react';",
          "/* require('react') */",
          "const sample = \"import React from 'react';\";",
          "export const text = sample;",
        ].join("\n")
      );
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });
    const reactTech = profile.technologies.find((t) => t.id === "react")!;
    assert.equal(reactTech.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");
    assert.deepEqual(reactTech.matchedFiles, []);
    assert.deepEqual(reactTech.testMatchedFiles, []);
  });

  it("distinguishes TEST_USAGE_DETECTED from production USAGE_DETECTED and supports subpaths/dynamic/CJS", () => {
    const projectDir = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "mixed-imports" }));
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "src", "nav.ts"),
        "import { useRouter } from 'next/navigation';\nexport { animate } from 'animejs';\n"
      );
      fs.writeFileSync(
        path.join(dir, "tests", "react-only.test.ts"),
        "const r = require('react');\nconst d = import('three');\nvoid r; void d;\n"
      );
    });

    const profile = inspectProject(projectDir, {
      frameworkRoot: REPO_ROOT,
      checkRuntime: false,
    });
    const nextTech = profile.technologies.find((t) => t.id === "nextjs")!;
    const animeTech = profile.technologies.find((t) => t.id === "animejs")!;
    const reactTech = profile.technologies.find((t) => t.id === "react")!;
    const threeTech = profile.technologies.find((t) => t.id === "threejs")!;

    assert.equal(nextTech.sourceUsageDetected, "USAGE_DETECTED");
    assert.equal(animeTech.sourceUsageDetected, "USAGE_DETECTED");
    assert.equal(reactTech.sourceUsageDetected, "TEST_USAGE_DETECTED");
    assert.equal(threeTech.sourceUsageDetected, "TEST_USAGE_DETECTED");
  });

  it("throws an error when inspecting a nonexistent directory", () => {
    assert.throws(
      () => inspectProject("/tmp/creatiq-definitely-does-not-exist-12345", { frameworkRoot: REPO_ROOT }),
      /does not exist/
    );
  });
});
