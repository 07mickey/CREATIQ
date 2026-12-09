#!/usr/bin/env node
/**
 * Zero-dependency Phase 1 structural and Markdown-link validator.
 * Intentionally avoids implementing a custom YAML parser; full YAML schema
 * validation is deferred to Phase 2 tooling.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

const errors = [];
let filesChecked = 0;
let linksChecked = 0;

function walk(dir, filterFn) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full, filterFn));
    } else if (filterFn(full)) {
      results.push(full);
    }
  }
  return results;
}

function checkFrontmatterKeys(filePath, requiredKeys) {
  const text = fs.readFileSync(filePath, "utf8");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    errors.push(`Missing YAML frontmatter: ${path.relative(ROOT, filePath)}`);
    return;
  }
  const fm = match[1];
  for (const key of requiredKeys) {
    const re = new RegExp(`^${key}:`, "m");
    if (!re.test(fm)) {
      errors.push(`Missing frontmatter key "${key}" in ${path.relative(ROOT, filePath)}`);
    }
  }
}

function checkYamlKeys(filePath, requiredKeys) {
  const text = fs.readFileSync(filePath, "utf8");
  for (const key of requiredKeys) {
    const re = new RegExp(`^${key}:`, "m");
    if (!re.test(text)) {
      errors.push(`Missing top-level key "${key}" in ${path.relative(ROOT, filePath)}`);
    }
  }
}

function checkMarkdownLinks(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const dir = path.dirname(filePath);
  const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
  let m;
  while ((m = linkRe.exec(text)) !== null) {
    const rawTarget = m[1].trim();
    if (
      rawTarget.startsWith("http://") ||
      rawTarget.startsWith("https://") ||
      rawTarget.startsWith("#") ||
      rawTarget.startsWith("mailto:")
    ) {
      continue;
    }
    const targetPath = rawTarget.split("#")[0];
    if (!targetPath) continue;
    linksChecked++;
    const resolved = path.resolve(dir, targetPath);
    if (!fs.existsSync(resolved)) {
      errors.push(
        `Broken relative link "${rawTarget}" in ${path.relative(ROOT, filePath)}`
      );
    }
  }
}

// 1. Check required Markdown modules
const ruleFiles = walk(path.join(ROOT, "core", "rules"), (f) => f.endsWith(".md"));
const skillFiles = walk(path.join(ROOT, "core", "skills"), (f) => path.basename(f) === "SKILL.md");
const workflowFiles = walk(path.join(ROOT, "workflows"), (f) => f.endsWith(".md"));

for (const f of [...ruleFiles, ...skillFiles, ...workflowFiles]) {
  filesChecked++;
  checkFrontmatterKeys(f, ["id", "kind", "version", "title", "description"]);
}

// 2. Check all Markdown files for broken internal links
const allMdFiles = [
  ...walk(path.join(ROOT, "core"), (f) => f.endsWith(".md")),
  ...workflowFiles,
  ...walk(path.join(ROOT, "adapters"), (f) => f.endsWith(".md")),
  ...walk(path.join(ROOT, "tests", "schema"), (f) => f.endsWith(".md")),
];

for (const f of allMdFiles) {
  checkMarkdownLinks(f);
}

// 3. Check technology & resource YAML descriptors
const techFiles = walk(path.join(ROOT, "catalog", "technologies"), (f) => f.endsWith(".yaml"));
for (const f of techFiles) {
  filesChecked++;
  checkYamlKeys(f, ["id", "name", "category", "detection", "recommended_skills"]);
}

const resourceFiles = walk(path.join(ROOT, "catalog", "resources"), (f) => f.endsWith(".yaml"));
for (const f of resourceFiles) {
  filesChecked++;
  checkYamlKeys(f, ["id", "name", "category", "capability_class", "verification_status", "licensing"]);
}

console.log(`Checked ${filesChecked} descriptor/module files and ${linksChecked} internal Markdown links.`);

if (errors.length > 0) {
  console.error(`\nValidation FAILED with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
} else {
  console.log("Validation PASSED: 0 structural or link errors.");
}
