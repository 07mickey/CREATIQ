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

const checks = {
  targetDir,
  testsPassed: testRes.status === 0,
  testExitCode: testRes.status,
  dependencies: Object.keys(pkg.dependencies ?? {}),
  devDependencies: Object.keys(pkg.devDependencies ?? {}),
  htmlMetrics: {
    hasMain: /<main[\s>]/i.test(html),
    hasH1: /<h1[\s>]/i.test(html),
    hasViewportMeta: /name=["']viewport["']/i.test(html),
    hasDivOnClick: /<div[^>]+onclick=/i.test(html),
  },
  cssMetrics: {
    hasFocusVisible: /:focus-visible/.test(css),
    hasReducedMotion: /prefers-reduced-motion/.test(css),
    hasResponsiveMediaQuery: /@media\s*\(/.test(css),
    bytes: Buffer.byteLength(css, "utf8"),
  },
  testOutputTail: (testRes.stdout + "\n" + testRes.stderr).trim().split("\n").slice(-10),
};

console.log(JSON.stringify(checks, null, 2));
