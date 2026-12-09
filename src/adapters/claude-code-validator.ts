import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import { inspectManagedBlockContent } from "../installer/file-operations.js";
import {
  checkRelativeLinksInMarkdown,
  MAX_SKILL_DESC_LEN,
  MAX_SKILL_NAME_LEN,
  SKILL_NAME_RE,
} from "./shared.js";

export interface ClaudeCodeConformanceResult {
  valid: boolean;
  ruleFilesChecked: number;
  skillFilesChecked: number;
  linksChecked: number;
  errors: string[];
  warnings: string[];
}

export function validateClaudeCodeWorkspace(projectRoot: string): ClaudeCodeConformanceResult {
  const absRoot = path.resolve(projectRoot);
  const errors: string[] = [];
  const warnings: string[] = [];
  let ruleFilesChecked = 0;
  let skillFilesChecked = 0;
  let linksChecked = 0;

  // 1. Validate .claude/rules/*.md
  const rulesDir = path.join(absRoot, ".claude", "rules");
  if (fs.existsSync(rulesDir)) {
    for (const entry of fs.readdirSync(rulesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      ruleFilesChecked++;
      const full = path.join(rulesDir, entry.name);
      const raw = fs.readFileSync(full, "utf8");
      const fm = extractFrontmatter(raw);
      let body = raw;
      if (fm) {
        body = fm.body;
        try {
          const parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
          if (parsed?.paths !== undefined) {
            if (
              !Array.isArray(parsed.paths) ||
              parsed.paths.length === 0 ||
              parsed.paths.some((p) => typeof p !== "string" || !p.trim())
            ) {
              errors.push(
                `Invalid "paths" frontmatter in ".claude/rules/${entry.name}": must be a non-empty array of glob strings.`
              );
            }
          }
        } catch (err) {
          errors.push(
            `Malformed YAML in ".claude/rules/${entry.name}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
      linksChecked += checkRelativeLinksInMarkdown(full, body, absRoot, errors);
    }
  }

  // 2. Validate .claude/skills/<name>/SKILL.md
  const skillsDir = path.join(absRoot, ".claude", "skills");
  const seenNames = new Set<string>();
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillMd = path.join(skillsDir, entry.name, "SKILL.md");
      if (!fs.existsSync(skillMd)) {
        errors.push(`Skill directory ".claude/skills/${entry.name}" is missing SKILL.md.`);
        continue;
      }
      skillFilesChecked++;
      const raw = fs.readFileSync(skillMd, "utf8");
      const fm = extractFrontmatter(raw);
      if (!fm) {
        errors.push(`Skill ".claude/skills/${entry.name}/SKILL.md" is missing YAML frontmatter.`);
        continue;
      }
      let parsed: Record<string, unknown>;
      try {
        parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
      } catch (err) {
        errors.push(
          `Malformed YAML in ".claude/skills/${entry.name}/SKILL.md": ${
            err instanceof Error ? err.message : String(err)
          }`
        );
        continue;
      }

      const name = parsed?.name;
      if (
        typeof name !== "string" ||
        name.length > MAX_SKILL_NAME_LEN ||
        !SKILL_NAME_RE.test(name) ||
        name !== entry.name
      ) {
        errors.push(
          `Invalid skill name "${String(name)}" in ".claude/skills/${entry.name}/SKILL.md" (must match folder name, <=64 chars, lowercase alphanumeric + single hyphens).`
        );
      } else if (seenNames.has(name)) {
        errors.push(`Duplicate skill name "${name}".`);
      } else {
        seenNames.add(name);
      }

      const desc = parsed?.description;
      if (typeof desc !== "string" || !desc.trim() || desc.length > MAX_SKILL_DESC_LEN) {
        errors.push(
          `Invalid skill description in ".claude/skills/${entry.name}/SKILL.md" (must be 1-${MAX_SKILL_DESC_LEN} chars).`
        );
      }

      if (
        parsed?.["disable-model-invocation"] !== undefined &&
        typeof parsed["disable-model-invocation"] !== "boolean"
      ) {
        errors.push(
          `Invalid "disable-model-invocation" in ".claude/skills/${entry.name}/SKILL.md": expected boolean.`
        );
      }

      linksChecked += checkRelativeLinksInMarkdown(skillMd, fm.body, absRoot, errors);
    }
  }

  // 3. Validate CLAUDE.md managed block if present
  const claudeMdPath = path.join(absRoot, "CLAUDE.md");
  if (fs.existsSync(claudeMdPath)) {
    const content = fs.readFileSync(claudeMdPath, "utf8");
    const inspection = inspectManagedBlockContent(content, "creatiq-core");
    if (inspection.status === "duplicate" || inspection.status === "malformed") {
      errors.push(`CLAUDE.md has ${inspection.status} CREATIQ managed-block markers.`);
    }
  }

  return {
    valid: errors.length === 0,
    ruleFilesChecked,
    skillFilesChecked,
    linksChecked,
    errors,
    warnings,
  };
}
