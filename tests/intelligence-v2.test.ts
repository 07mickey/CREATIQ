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

  it("detects tailwindcss, typescript, and motion accurately and recommends upgraded skills", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({
          name: "v2-tech-app",
          dependencies: { react: "^19.0.0", motion: "^12.0.0" },
          devDependencies: { tailwindcss: "^4.0.0", typescript: "^5.7.0" },
        })
      );
      fs.writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true } }));
      fs.mkdirSync(path.join(dir, "src"));
      fs.writeFileSync(
        path.join(dir, "src", "Hero.tsx"),
        `import { motion } from "motion/react";\nexport function Hero() { return <motion.div />; }\n`
      );
    });

    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const byId = new Map(profile.technologies.map((t) => [t.id, t]));

    assert.equal(byId.get("tailwindcss")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("typescript")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("motion")?.technologyDeclared, "declared_in_manifest");
    assert.equal(byId.get("motion")?.sourceUsageDetected, "USAGE_DETECTED");

    const report = recommendSkills(profile, REPO_ROOT, "create");
    const recIds = new Set(report.recommendations.map((r) => r.skillId));
    assert.equal(recIds.has("engineering/design-tokens-and-css"), true);
    assert.equal(recIds.has("engineering/frontend-architecture"), true);
  });

  it("does not false-positive Motion usage on plain CSS transitions or string literals", () => {
    const proj = makeTempProject((dir) => {
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "plain-css-app" }));
      fs.writeFileSync(path.join(dir, "styles.css"), ".btn { transition: opacity 0.2s ease; }\n");
      fs.mkdirSync(path.join(dir, "src"));
      fs.writeFileSync(
        path.join(dir, "src", "note.ts"),
        `// import { motion } from "motion/react";\nexport const msg = "from 'motion/react'";\n`
      );
    });

    const profile = inspectProject(proj, { frameworkRoot: REPO_ROOT, checkRuntime: false });
    const motionTech = profile.technologies.find((t) => t.id === "motion");
    assert.ok(motionTech);
    assert.equal(motionTech.technologyDeclared, "not_declared");
    assert.equal(motionTech.sourceUsageDetected, "NO_USAGE_DETECTED_IN_SCANNED_FILES");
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
  });
});
