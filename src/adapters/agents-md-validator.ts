import fs from "node:fs";
import path from "node:path";
import { inspectManagedBlockContent } from "../installer/file-operations.js";
import { MAX_AGENTS_MD_BYTES_WARNING } from "./agents-md.js";

export interface AgentsMdConformanceResult {
  valid: boolean;
  filesChecked: number;
  linksChecked: number;
  byteLength: number;
  errors: string[];
  warnings: string[];
}

export function validateAgentsMdWorkspace(projectRoot: string): AgentsMdConformanceResult {
  const absRoot = path.resolve(projectRoot);
  const agentsMdPath = path.join(absRoot, "AGENTS.md");
  const errors: string[] = [];
  const warnings: string[] = [];
  let filesChecked = 0;
  let linksChecked = 0;
  let byteLength = 0;

  if (!fs.existsSync(agentsMdPath)) {
    errors.push("Missing AGENTS.md at workspace root.");
    return { valid: false, filesChecked, linksChecked, byteLength, errors, warnings };
  }

  filesChecked = 1;
  const content = fs.readFileSync(agentsMdPath, "utf8");
  byteLength = Buffer.byteLength(content, "utf8");

  // Portable AGENTS.md must not start with YAML frontmatter
  if (/^---\r?\n[\s\S]*?\r?\n---/.test(content)) {
    errors.push("AGENTS.md must be plain Markdown without YAML frontmatter.");
  }

  const inspection = inspectManagedBlockContent(content, "creatiq-core");
  if (inspection.status === "duplicate" || inspection.status === "malformed") {
    errors.push(`AGENTS.md has ${inspection.status} CREATIQ managed-block markers.`);
  } else if (inspection.status === "absent") {
    errors.push("AGENTS.md does not contain a CREATIQ managed block (creatiq-core).");
  } else if (!inspection.blockContent?.includes("<!-- creatiq-source:")) {
    errors.push("AGENTS.md managed block is missing canonical creatiq-source traceability.");
  }

  if (byteLength > MAX_AGENTS_MD_BYTES_WARNING) {
    warnings.push(
      `AGENTS.md is ${byteLength} bytes (exceeds ${MAX_AGENTS_MD_BYTES_WARNING} byte guideline).`
    );
  }

  const re = /\[[^\]]+\]\(([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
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
    const resolved = path.resolve(absRoot, targetPath);
    if (!fs.existsSync(resolved)) {
      errors.push(`Broken relative link "${rawTarget}" in AGENTS.md.`);
    }
  }

  return {
    valid: errors.length === 0,
    filesChecked,
    linksChecked,
    byteLength,
    errors,
    warnings,
  };
}
