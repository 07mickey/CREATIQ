import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";

export interface ValidationIssue {
  file: string;
  code:
    | "MALFORMED_YAML"
    | "MISSING_FRONTMATTER"
    | "INVALID_DESCRIPTOR"
    | "DUPLICATE_ID"
    | "BROKEN_REFERENCE"
    | "BROKEN_LINK";
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  filesChecked: number;
  linksChecked: number;
  issues: ValidationIssue[];
}

const VALID_MODULE_KINDS = new Set(["rule", "skill", "workflow"]);
const VALID_RESOURCE_CATEGORIES = new Set([
  "component-libraries",
  "motion",
  "inspiration",
  "visual-assets",
  "color-design-systems",
  "3d-maps",
]);
const VALID_CAPABILITY_CLASSES = new Set([
  "npm-package",
  "npm-library",
  "npm-engine",
  "cli-registry",
  "copy-paste-snippet",
  "visual-reference-only",
  "static-asset-generator",
  "asset-pack",
  "token-generator",
  "hosted-sdk",
]);
const VALID_VERIFICATION_STATUSES = new Set(["verified", "partial", "unverified"]);

function walk(dir: string, filterFn: (filePath: string) => boolean): string[] {
  const results: string[] = [];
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

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

export function extractFrontmatter(markdown: string): { rawYaml: string; body: string } | null {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) return null;
  return { rawYaml: match[1], body: match[2] };
}

export function validateFrameworkRoot(rootDir: string): ValidationResult {
  const issues: ValidationIssue[] = [];
  let filesChecked = 0;
  let linksChecked = 0;

  const canonicalIds = new Map<string, string>();
  const techIds = new Map<string, string>();
  const resourceIds = new Map<string, string>();

  const pendingModuleRefs: Array<{ file: string; requires: string[]; references: string[] }> = [];
  const pendingTechRefs: Array<{ file: string; recommendedSkills: string[] }> = [];

  const rel = (p: string) => path.relative(rootDir, p);

  // 1. Validate canonical Markdown modules (rules, skills, workflows)
  const ruleFiles = walk(path.join(rootDir, "core", "rules"), (f) => f.endsWith(".md"));
  const skillFiles = walk(
    path.join(rootDir, "core", "skills"),
    (f) => path.basename(f) === "SKILL.md"
  );
  const workflowFiles = walk(path.join(rootDir, "workflows"), (f) => f.endsWith(".md"));

  for (const file of [...ruleFiles, ...skillFiles, ...workflowFiles]) {
    filesChecked++;
    const content = fs.readFileSync(file, "utf8");
    const fm = extractFrontmatter(content);
    if (!fm) {
      issues.push({
        file: rel(file),
        code: "MISSING_FRONTMATTER",
        message: "Missing YAML frontmatter block.",
      });
      continue;
    }

    let parsed: unknown;
    try {
      parsed = parseYaml(fm.rawYaml);
    } catch (err) {
      issues.push({
        file: rel(file),
        code: "MALFORMED_YAML",
        message: err instanceof Error ? err.message : "Failed to parse YAML frontmatter.",
      });
      continue;
    }

    if (!isRecord(parsed)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: "Frontmatter must be a YAML mapping/object.",
      });
      continue;
    }

    for (const key of ["id", "kind", "version", "title", "description"]) {
      if (!isNonEmptyString(parsed[key])) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: `Missing or invalid string field "${key}".`,
        });
      }
    }

    if (isNonEmptyString(parsed.kind) && !VALID_MODULE_KINDS.has(parsed.kind)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: `Invalid kind "${parsed.kind}". Expected rule | skill | workflow.`,
      });
    }

    if (isNonEmptyString(parsed.id)) {
      const existing = canonicalIds.get(parsed.id);
      if (existing) {
        issues.push({
          file: rel(file),
          code: "DUPLICATE_ID",
          message: `Duplicate canonical id "${parsed.id}" (already defined in ${existing}).`,
        });
      } else {
        canonicalIds.set(parsed.id, rel(file));
      }
    }

    const requires = Array.isArray(parsed.requires)
      ? parsed.requires.filter((x): x is string => typeof x === "string")
      : [];
    const references = Array.isArray(parsed.references)
      ? parsed.references.filter((x): x is string => typeof x === "string")
      : [];
    pendingModuleRefs.push({ file: rel(file), requires, references });
  }

  // 2. Validate technology descriptors
  const techFiles = walk(path.join(rootDir, "catalog", "technologies"), (f) => f.endsWith(".yaml"));
  for (const file of techFiles) {
    filesChecked++;
    let parsed: unknown;
    try {
      parsed = parseYaml(fs.readFileSync(file, "utf8"));
    } catch (err) {
      issues.push({
        file: rel(file),
        code: "MALFORMED_YAML",
        message: err instanceof Error ? err.message : "Failed to parse YAML.",
      });
      continue;
    }

    if (!isRecord(parsed)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: "Technology descriptor must be a YAML object.",
      });
      continue;
    }

    for (const key of ["id", "name", "category"]) {
      if (!isNonEmptyString(parsed[key])) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: `Missing or invalid string field "${key}".`,
        });
      }
    }

    if (!isRecord(parsed.detection)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: 'Missing or invalid "detection" object.',
      });
    } else {
      for (const listField of ["source_extensions", "css_directives", "npm_packages", "config_files"] as const) {
        const val = parsed.detection[listField];
        if (val !== undefined && (!Array.isArray(val) || val.some((item) => !isNonEmptyString(item)))) {
          issues.push({
            file: rel(file),
            code: "INVALID_DESCRIPTOR",
            message: `Field "detection.${listField}" must be an array of non-empty strings.`,
          });
        }
      }
    }

    if (!Array.isArray(parsed.recommended_skills)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: 'Missing or invalid "recommended_skills" array.',
      });
    } else {
      pendingTechRefs.push({
        file: rel(file),
        recommendedSkills: parsed.recommended_skills.filter(
          (x): x is string => typeof x === "string"
        ),
      });
    }

    if (isNonEmptyString(parsed.id)) {
      const existing = techIds.get(parsed.id);
      if (existing) {
        issues.push({
          file: rel(file),
          code: "DUPLICATE_ID",
          message: `Duplicate technology id "${parsed.id}" (already defined in ${existing}).`,
        });
      } else {
        techIds.set(parsed.id, rel(file));
      }
    }
  }

  // 3. Validate resource descriptors
  const resourceFiles = walk(path.join(rootDir, "catalog", "resources"), (f) =>
    f.endsWith(".yaml")
  );
  for (const file of resourceFiles) {
    filesChecked++;
    let parsed: unknown;
    try {
      parsed = parseYaml(fs.readFileSync(file, "utf8"));
    } catch (err) {
      issues.push({
        file: rel(file),
        code: "MALFORMED_YAML",
        message: err instanceof Error ? err.message : "Failed to parse YAML.",
      });
      continue;
    }

    if (!isRecord(parsed)) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: "Resource descriptor must be a YAML object.",
      });
      continue;
    }

    for (const key of [
      "id",
      "name",
      "category",
      "subcategory",
      "capability_class",
      "official_url",
      "docs_url",
      "verification_status",
    ]) {
      if (!isNonEmptyString(parsed[key])) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: `Missing or invalid string field "${key}".`,
        });
      }
    }

    if (
      isNonEmptyString(parsed.category) &&
      !VALID_RESOURCE_CATEGORIES.has(parsed.category)
    ) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: `Invalid resource category "${parsed.category}".`,
      });
    }

    if (
      isNonEmptyString(parsed.capability_class) &&
      !VALID_CAPABILITY_CLASSES.has(parsed.capability_class)
    ) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: `Invalid capability_class "${parsed.capability_class}".`,
      });
    }

    if (
      isNonEmptyString(parsed.verification_status) &&
      !VALID_VERIFICATION_STATUSES.has(parsed.verification_status)
    ) {
      issues.push({
        file: rel(file),
        code: "INVALID_DESCRIPTOR",
        message: `Invalid verification_status "${parsed.verification_status}".`,
      });
    }

    for (const section of [
      "access_methods",
      "licensing",
      "pricing_and_account",
      "requirements",
      "quality_notes",
    ]) {
      if (!isRecord(parsed[section])) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: `Missing or invalid "${section}" object.`,
        });
      }
    }

    // Provenance & status consistency checks
    for (const urlField of ["official_url", "docs_url"] as const) {
      const val = parsed[urlField];
      if (isNonEmptyString(val) && !/^https?:\/\/.+/.test(val)) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: `Field "${urlField}" must be an http(s) URL (got "${val}").`,
        });
      }
    }

    if (parsed.verification_status === "verified") {
      if (!isNonEmptyString(parsed.last_verified) || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.last_verified)) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: 'Verified resource must include "last_verified" in YYYY-MM-DD format.',
        });
      }
      if (isRecord(parsed.licensing)) {
        if (!isNonEmptyString(parsed.licensing.type) || parsed.licensing.type === "unknown") {
          issues.push({
            file: rel(file),
            code: "INVALID_DESCRIPTOR",
            message: 'Verified resource cannot have an empty or "unknown" licensing.type.',
          });
        }
        if (!isNonEmptyString(parsed.licensing.verification_note)) {
          issues.push({
            file: rel(file),
            code: "INVALID_DESCRIPTOR",
            message: "Verified resource must include a non-empty licensing.verification_note.",
          });
        }
      }
    } else if (parsed.verification_status === "unverified") {
      if (isRecord(parsed.licensing) && !isNonEmptyString(parsed.licensing.verification_note)) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: "Unverified resource must include licensing.verification_note explaining what evidence is missing.",
        });
      }
      if (
        (parsed.capability_class === "npm-package" || parsed.capability_class === "cli-registry") &&
        isRecord(parsed.requirements) &&
        parsed.requirements.install_approval_required === false
      ) {
        issues.push({
          file: rel(file),
          code: "INVALID_DESCRIPTOR",
          message: "Unverified package/CLI resource cannot set requirements.install_approval_required to false.",
        });
      }
    }

    if (isNonEmptyString(parsed.id)) {
      const existing = resourceIds.get(parsed.id);
      if (existing) {
        issues.push({
          file: rel(file),
          code: "DUPLICATE_ID",
          message: `Duplicate resource id "${parsed.id}" (already defined in ${existing}).`,
        });
      } else {
        resourceIds.set(parsed.id, rel(file));
      }
    }
  }

  // 4. Validate cross-references
  for (const mod of pendingModuleRefs) {
    for (const reqId of mod.requires) {
      if (!canonicalIds.has(reqId)) {
        issues.push({
          file: mod.file,
          code: "BROKEN_REFERENCE",
          message: `Unknown required module ID "${reqId}".`,
        });
      }
    }
    for (const refPath of mod.references) {
      const absRef = path.resolve(rootDir, refPath);
      if (!fs.existsSync(absRef)) {
        issues.push({
          file: mod.file,
          code: "BROKEN_REFERENCE",
          message: `Missing reference file "${refPath}".`,
        });
      }
    }
  }

  for (const tech of pendingTechRefs) {
    for (const skillId of tech.recommendedSkills) {
      if (!canonicalIds.has(skillId)) {
        issues.push({
          file: tech.file,
          code: "BROKEN_REFERENCE",
          message: `Unknown recommended skill ID "${skillId}".`,
        });
      }
    }
  }

  // 5. Validate relative Markdown links
  const allMdFiles = [
    ...walk(path.join(rootDir, "core"), (f) => f.endsWith(".md")),
    ...workflowFiles,
    ...walk(path.join(rootDir, "adapters"), (f) => f.endsWith(".md")),
    ...walk(path.join(rootDir, "tests", "schema"), (f) => f.endsWith(".md")),
  ];

  for (const file of allMdFiles) {
    const text = fs.readFileSync(file, "utf8");
    const dir = path.dirname(file);
    const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = linkRe.exec(text)) !== null) {
      const rawTarget = match[1].trim();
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
        issues.push({
          file: rel(file),
          code: "BROKEN_LINK",
          message: `Broken relative link "${rawTarget}".`,
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    filesChecked,
    linksChecked,
    issues,
  };
}
