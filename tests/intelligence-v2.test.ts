import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inspectProject } from "../src/inspector/index.js";
import { loadCanonicalCatalog, recommendSkills } from "../src/skills/index.js";
import { validateFrameworkRoot } from "../src/validator/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeTempProject(setup: (dir: string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creatiq-v2-"));
  setup(dir);
  return dir;
}

describe("Phase 2 — Intelligence Quality 2.0 & Technology Descriptors", () => {
  it("validates the live catalog including tailwindcss, typescript, and motion descriptors", () => {
    const res = validateFrameworkRoot(REPO_ROOT);
    assert.equal(res.valid, true, `Validation issues: ${JSON.stringify(res.issues)}`);
    assert.equal(res.issues.length, 0);
  });

  it("detects declared vs installed vs usage for Tailwind v4, TypeScript (with JS coexistence), and Motion", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({
          name: "v2-tech-app",
          dependencies: { react: "^19.0.0", motion: "^12.0.0" },
          devDependencies: { "@tailwindcss/vite": "^4.0.0", typescript: "^5.7.0" },
        })
      );
      fs.writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true } }));
      for (const pkg of ["react", "motion", "@tailwindcss/vite", "typescript"]) {
        const pkgDir = path.join(dir, "node_modules", pkg);
        fs.mkdirSync(pkgDir, { recursive: true });
        fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify({ name: pkg, version: "1.0.0" }));
      }
      fs.mkdirSync(path.join(dir, "src"));
      fs.writeFileSync(path.join(dir, "src", "app.css"), `@import "tailwindcss";\n@theme {\n  --color-brand: #111;\n}\n`);
      fs.writeFileSync(path.join(dir, "src", "Hero.tsx"), `import { motion } from "motion/react";\nexport function Hero() { return <motion.div />; }\n`);
      fs.writeFileSync(path.join(dir, "src", "legacy.js"), `export const legacy = true;\n`);
    });

    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const byId = new Map(profile.technologies.map((t) => [t.id, t]));

    assert.equal(byId.get("tailwindcss")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("tailwindcss")?.dependencyInstalled, "installed");
    assert.equal(byId.get("tailwindcss")?.sourceUsageDetected, "USAGE_DETECTED");

    const tsEntry = byId.get("typescript");
    assert.equal(tsEntry?.technologyDeclared, "declared_in_manifest");
    assert.equal(tsEntry?.dependencyInstalled, "installed");
    assert.equal(tsEntry?.sourceUsageDetected, "USAGE_DETECTED");
    assert.ok(tsEntry?.scanNotes.some((n) => n.includes("Coexists with 1 JS/JSX file(s)")));

    assert.equal(byId.get("motion")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("motion")?.dependencyInstalled, "installed");
    assert.equal(byId.get("motion")?.sourceUsageDetected, "USAGE_DETECTED");

    // Verify general-task recommendation triggers from detected technologies without task=create defaults
    const report = recommendSkills(profile, REPO_ROOT, "general");
    const recIds = new Set(report.recommendations.map((r) => r.skillId));
    assert.equal(recIds.has("engineering/design-tokens-and-css"), true);
    assert.equal(recIds.has("engineering/frontend-architecture"), true);
    assert.equal(recIds.has("engineering/contract-preservation"), true);
  });

  it("detects legacy framer-motion and Tailwind v3 config + @tailwind directives", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({
          name: "legacy-stack",
          dependencies: { "framer-motion": "^11.0.0" },
          devDependencies: { tailwindcss: "^3.4.0" },
        })
      );
      fs.writeFileSync(path.join(dir, "tailwind.config.js"), "module.exports = { content: ['./src/**/*'] };\n");
      const fmDir = path.join(dir, "node_modules", "framer-motion");
      fs.mkdirSync(fmDir, { recursive: true });
      fs.writeFileSync(path.join(fmDir, "package.json"), JSON.stringify({ name: "framer-motion", version: "11.0.0" }));
      fs.mkdirSync(path.join(dir, "src"));
      fs.writeFileSync(path.join(dir, "src", "index.css"), "@tailwind base;\n@tailwind utilities;\n");
      fs.writeFileSync(path.join(dir, "src", "Card.jsx"), `import { motion } from "framer-motion";\nexport const Card = () => <motion.div />;\n`);
    });

    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const byId = new Map(profile.technologies.map((t) => [t.id, t]));

    assert.equal(profile.stylingHints.includes("tailwind.config.js"), true);
    assert.equal(byId.get("tailwindcss")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("tailwindcss")?.dependencyInstalled, "not_installed");
    assert.equal(byId.get("tailwindcss")?.sourceUsageDetected, "USAGE_DETECTED");

    assert.equal(byId.get("motion")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("motion")?.dependencyInstalled, "installed");
    assert.equal(byId.get("motion")?.sourceUsageDetected, "USAGE_DETECTED");
  });

  it("avoids false positives on JS-only TS devDep, CSS comments/strings, and plain CSS transitions", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "plain-css-app", devDependencies: { typescript: "^5.7.0" } })
      );
      fs.writeFileSync(
        path.join(dir, "styles.css"),
        `/* @import "tailwindcss"; @tailwind base; */\n.btn { content: "@tailwind base"; transition: opacity 0.2s ease; }\n`
      );
      fs.mkdirSync(path.join(dir, "src"));
      fs.writeFileSync(
        path.join(dir, "src", "note.js"),
        `// import { motion } from "motion/react";\nexport const msg = "from 'motion/react'";\n`
      );
    });

    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const byId = new Map(profile.technologies.map((t) => [t.id, t]));

    assert.equal(byId.get("typescript")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("typescript")?.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");
    assert.equal(byId.get("tailwindcss")?.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");
    assert.equal(byId.get("motion")?.technologyDeclared, "not_declared");
    assert.equal(byId.get("motion")?.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");
  });

  it("reports USAGE_UNKNOWN_OR_INCOMPLETE when source scan is skipped", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "skip-scan", devDependencies: { typescript: "^5.7.0", tailwindcss: "^4.0.0" } }));
    });
    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false, skipSourceScan: true });
    const byId = new Map(profile.technologies.map((t) => [t.id, t]));
    assert.equal(byId.get("typescript")?.sourceUsageDetected, "USAGE_UNKNOWN_OR_INCOMPLETE");
    assert.equal(byId.get("tailwindcss")?.sourceUsageDetected, "USAGE_UNKNOWN_OR_INCOMPLETE");
  });

  it("keeps upgraded design-critique and design-tokens-and-css on-demand with valid boundaries", () => {
    const catalog = loadCanonicalCatalog(REPO_ROOT);
    const critique = catalog.get("quality/design-critique");
    const tokens = catalog.get("engineering/design-tokens-and-css");
    assert.ok(critique);
    assert.ok(tokens);
    assert.equal(critique.alwaysOn, false);
    assert.equal(tokens.alwaysOn, false);
    assert.equal(critique.version, "0.2.0");
    assert.equal(tokens.version, "0.2.0");
    assert.ok(tokens.references.includes("core/references/wcag-aa-checklist.md"));
  });
});
