import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import {
  MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING,
  MAX_RULE_CHARS_WARNING,
  MAX_SKILL_DESC_LEN,
  MAX_SKILL_NAME_LEN,
  SKILL_NAME_RE,
  VALID_ANTIGRAVITY_TRIGGERS,
} from "./antigravity.js";

export interface AntigravityConformanceResult {
  valid: boolean;
  ruleFilesChecked: number;
  skillFilesChecked: number;
  linksChecked: number;
  errors: string[];
  warnings: string[];
}

/**
 * Validates static conformance of emitted .agents/rules and .agents/skills
 * inside a target workspace against Antigravity & agentskills.io specs.
 */
export function validateAntigravityWorkspace(projectRoot: string): AntigravityConformanceResult {
  const absRoot = path.resolve(projectRoot);
  const errors: string[] = [];
  const warnings: string[] = [];
  let ruleFilesChecked = 0;
  let skillFilesChecked = 0;
  let linksChecked = 0;
  let aggregateAlwaysOnChars = 0;

  const rulesDir = path.join(absRoot, ".agents", "rules");
  if (fs.existsSync(rulesDir)) {
    for (const entry of fs.readdirSync(rulesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        errors.push(
          `Unsupported nested directory ".agents/rules/${entry.name}/": Antigravity rules must live directly under .agents/rules/.`
        );
        continue;
      }
      if (!entry.name.endsWith(".md")) continue;
      ruleFilesChecked++;
      const full = path.join(rulesDir, entry.name);
      const raw = fs.readFileSync(full, "utf8");
      const fm = extractFrontmatter(raw);
      if (!fm) {
        errors.push(`Rule ".agents/rules/${entry.name}" is missing YAML frontmatter.`);
        continue;
      }
      let parsed: Record<string, unknown>;
      try {
        parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
      } catch (err) {
        errors.push(
          `Malformed YAML in ".agents/rules/${entry.name}": ${
            err instanceof Error ? err.message : String(err)
          }`
        );
        continue;
      }
      const trigger = parsed?.trigger;
      if (typeof trigger !== "string" || !VALID_ANTIGRAVITY_TRIGGERS.has(trigger)) {
        errors.push(`Invalid trigger "${String(trigger)}" in ".agents/rules/${entry.name}".`);
      }
      if (trigger === "glob" && (typeof parsed.globs !== "string" || !parsed.globs.trim())) {
        errors.push(`Rule ".agents/rules/${entry.name}" with trigger "glob" requires "globs".`);
      }
      if (trigger === "model_decision" && (typeof parsed.description !== "string" || !parsed.description.trim())) {
        errors.push(
          `Rule ".agents/rules/${entry.name}" with trigger "model_decision" requires "description".`
        );
      }
      if (raw.length > MAX_RULE_CHARS_WARNING) {
        warnings.push(
          `Rule ".agents/rules/${entry.name}" (${raw.length} chars) exceeds ${MAX_RULE_CHARS_WARNING} chars.`
        );
      }
      if (trigger === "always_on") {
        aggregateAlwaysOnChars += raw.length;
      }
      linksChecked += checkRelativeLinksInFile(full, fm.body, absRoot, errors);
    }
  }

  if (aggregateAlwaysOnChars > MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING) {
    warnings.push(
      `Aggregate always_on rules (${aggregateAlwaysOnChars} chars) exceed ${MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING} chars.`
    );
  }

  const skillsDir = path.join(absRoot, ".agents", "skills");
  const seenSkillNames = new Set<string>();
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillMd = path.join(skillsDir, entry.name, "SKILL.md");
      if (!fs.existsSync(skillMd)) {
        errors.push(`Skill directory ".agents/skills/${entry.name}" is missing SKILL.md.`);
        continue;
      }
      skillFilesChecked++;
      const raw = fs.readFileSync(skillMd, "utf8");
      const fm = extractFrontmatter(raw);
      if (!fm) {
        errors.push(`Skill ".agents/skills/${entry.name}/SKILL.md" is missing YAML frontmatter.`);
        continue;
      }
      let parsed: Record<string, unknown>;
      try {
        parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
      } catch (err) {
        errors.push(
          `Malformed YAML in ".agents/skills/${entry.name}/SKILL.md": ${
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
          `Invalid skill name "${String(name)}" in ".agents/skills/${entry.name}/SKILL.md" (must match folder name, <=64 chars, lowercase alphanumeric + single hyphens).`
        );
      } else if (seenSkillNames.has(name)) {
        errors.push(`Duplicate skill name "${name}".`);
      } else {
        seenSkillNames.add(name);
      }

      const desc = parsed?.description;
      if (typeof desc !== "string" || !desc.trim() || desc.length > MAX_SKILL_DESC_LEN) {
        errors.push(
          `Invalid skill description in ".agents/skills/${entry.name}/SKILL.md" (must be 1-${MAX_SKILL_DESC_LEN} chars).`
        );
      }

      linksChecked += checkRelativeLinksInFile(skillMd, fm.body, absRoot, errors);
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

function checkRelativeLinksInFile(
  filePath: string,
  body: string,
  absRoot: string,
  errors: string[]
): number {
  let count = 0;
  const dir = path.dirname(filePath);
  const re = /\[[^\]]+\]\(([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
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
    count++;
    const resolved = path.resolve(dir, targetPath);
    if (!fs.existsSync(resolved)) {
      errors.push(
        `Broken relative link "${rawTarget}" in ${path.relative(absRoot, filePath)}.`
      );
    }
  }
  return count;
}
