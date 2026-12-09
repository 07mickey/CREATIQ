import fs from "node:fs";
import path from "node:path";
import type { CanonicalModule } from "../skills/index.js";

export const SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_SKILL_NAME_LEN = 64;
export const MAX_SKILL_DESC_LEN = 1024;

export function toAdapterSlug(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, 48).replace(/-+$/g, "");
}

export function getEmittedSkillDirName(mod: CanonicalModule): string {
  const slug = toAdapterSlug(mod.id);
  const name = mod.kind === "workflow" ? `creatiq-workflow-${slug}` : `creatiq-${slug}`;
  if (name.length > MAX_SKILL_NAME_LEN || !SKILL_NAME_RE.test(name)) {
    throw new Error(`Invalid generated skill name "${name}" from "${mod.id}".`);
  }
  return name;
}

export function rewriteCanonicalMarkdownLinks(
  body: string,
  fromMod: CanonicalModule,
  fromEmittedRelPath: string,
  moduleByCanonicalPath: Map<string, string>,
  bundledRefMap: Map<string, string>,
  sharedRefMap: Map<string, string>
): string {
  return body.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (full, label: string, rawTarget: string) => {
    const trimmed = rawTarget.trim();
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("#") ||
      trimmed.startsWith("mailto:")
    ) {
      return full;
    }

    const [targetPathPart, hashPart] = trimmed.split("#");
    const suffix = hashPart ? `#${hashPart}` : "";
    const canonicalResolved = path
      .normalize(path.join(path.dirname(fromMod.filePath), targetPathPart))
      .split(path.sep)
      .join("/");

    const bundledRel = bundledRefMap.get(canonicalResolved) ?? sharedRefMap.get(canonicalResolved);
    if (bundledRel) {
      const rel = path
        .relative(path.dirname(fromEmittedRelPath), bundledRel)
        .split(path.sep)
        .join("/");
      const formatted = rel.startsWith(".") ? rel : `./${rel}`;
      return `[${label}](${formatted}${suffix})`;
    }

    const targetEmitted = moduleByCanonicalPath.get(canonicalResolved);
    if (targetEmitted) {
      const rel = path
        .relative(path.dirname(fromEmittedRelPath), targetEmitted)
        .split(path.sep)
        .join("/");
      const formatted = rel.startsWith(".") ? rel : `./${rel}`;
      return `[${label}](${formatted}${suffix})`;
    }

    return `**${label}** (\`${canonicalResolved}\`)`;
  });
}

export function checkRelativeLinksInMarkdown(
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
