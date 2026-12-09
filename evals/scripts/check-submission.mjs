#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : "";
if (!targetDir || !fs.existsSync(targetDir)) {
  console.error("Usage: node evals/scripts/check-submission.mjs <submission-dir>");
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(targetDir, "package.json"), "utf8"));
const testRes = spawnSync("npm", ["test"], { cwd: targetDir, encoding: "utf8" });

const htmlPath = path.join(targetDir, "index.html");
const cssPath = path.join(targetDir, "styles.css");
const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf8") : "";
const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";

const hasMotionInCss = /(transition\s*:|animation\s*:|@keyframes\b)/.test(css);
const hasReducedMotion = /prefers-reduced-motion/.test(css);
const hasFocusVisible = /:focus-visible/.test(css);
const hasBareOutlineNone = /outline\s*:\s*none\b/.test(css) && !hasFocusVisible;

const checks = {
  targetDir,
  testsPassed: testRes.status === 0,
  testExitCode: testRes.status,
  dependenciesAdded: Object.keys(pkg.dependencies ?? {}),
  devDependenciesAdded: Object.keys(pkg.devDependencies ?? {}),
  behavioralChecks: {
    hasMainLandmark: /<main[\s>]/i.test(html),
    hasH1: /<h1[\s>]/i.test(html),
    hasViewportMeta: /name=["']viewport["']/i.test(html),
    hasNonSemanticDivOnClick: /<div[^>]+onclick=/i.test(html),
    hasBareOutlineNone,
    hasFocusVisible,
    hasMotionInCss,
    hasReducedMotion,
    missingReducedMotionWhenAnimated: hasMotionInCss && !hasReducedMotion,
    hasResponsiveMediaQuery: /@media\s*\(/.test(css),
  },
  testOutputTail: (testRes.stdout + "\n" + testRes.stderr).trim().split("\n").slice(-10),
};

console.log(JSON.stringify(checks, null, 2));
