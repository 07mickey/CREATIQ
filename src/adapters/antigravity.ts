import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import type { CanonicalModule } from "../skills/index.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

export const VALID_ANTIGRAVITY_TRIGGERS = new Set([
  "always_on",
  "model_decision",
  "glob",
  "manual",
]);
export const SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_SKILL_NAME_LEN = 64;
export const MAX_SKILL_DESC_LEN = 1024;
export const MAX_RULE_CHARS_WARNING = 6000;
export const MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING = 18000;

export function toAntigravitySlug(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, 48).replace(/-+$/g, "");
}

function getEmittedSkillDirName(mod: CanonicalModule): string {
  const slug = toAntigravitySlug(mod.id);
  const name = mod.kind === "workflow" ? `creatiq-workflow-${slug}` : `creatiq-${slug}`;
  if (name.length > MAX_SKILL_NAME_LEN || !SKILL_NAME_RE.test(name)) {
    throw new Error(`Invalid generated Antigravity skill name "${name}" from "${mod.id}".`);
  }
  return name;
}

function rewriteCanonicalLinks(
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

    // Resolve relative to canonical source file inside frameworkRoot
    const canonicalResolved = path
      .normalize(path.join(path.dirname(fromMod.filePath), targetPathPart))
      .split(path.sep)
      .join("/");

    // 1. Check if it points to a bundled reference inside this skill or shared emitted references
    const bundledRel = bundledRefMap.get(canonicalResolved) ?? sharedRefMap.get(canonicalResolved);
    if (bundledRel) {
      const relFromEmitted = path
        .relative(path.dirname(fromEmittedRelPath), bundledRel)
        .split(path.sep)
        .join("/");
      const formatted = relFromEmitted.startsWith(".") ? relFromEmitted : `./${relFromEmitted}`;
      return `[${label}](${formatted}${suffix})`;
    }

    // 2. Check if it points to another emitted canonical module
    const targetEmittedPath = moduleByCanonicalPath.get(canonicalResolved);
    if (targetEmittedPath) {
      const relFromEmitted = path
        .relative(path.dirname(fromEmittedRelPath), targetEmittedPath)
        .split(path.sep)
        .join("/");
      const formatted = relFromEmitted.startsWith(".") ? relFromEmitted : `./${relFromEmitted}`;
      return `[${label}](${formatted}${suffix})`;
    }

    // 3. Do not emit broken relative links to un-selected canonical files
    return `**${label}** (\`${canonicalResolved}\`)`;
  });
}

export const antigravityEmitter: AdapterEmitter = {
  target: "antigravity",
  emit(frameworkRoot, modules, selectedSkillIds) {
    const emissions: PlannedFileEmission[] = [];
    const warnings: string[] = [];
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;

    const selectedModules = modules.filter(
      (mod) => mod.kind === "rule" || !filterSet || filterSet.has(mod.id)
    );

    // Pre-compute canonical path -> emitted .agents/ path map for clean link rewriting
    const moduleByCanonicalPath = new Map<string, string>();
    const sharedRefMap = new Map<string, string>();
    const seenNames = new Set<string>();

    for (const mod of selectedModules) {
      const normCanon = mod.filePath.split(path.sep).join("/");
      if (mod.kind === "rule") {
        const ruleFile = `.agents/rules/creatiq-${toAntigravitySlug(mod.id)}.md`;
        if (seenNames.has(ruleFile)) {
          throw new Error(`Antigravity rule collision on "${ruleFile}".`);
        }
        seenNames.add(ruleFile);
        moduleByCanonicalPath.set(normCanon, ruleFile);
      } else {
        const dirName = getEmittedSkillDirName(mod);
        const skillFile = `.agents/skills/${dirName}/SKILL.md`;
        if (seenNames.has(skillFile)) {
          throw new Error(`Antigravity skill collision on "${skillFile}".`);
        }
        seenNames.add(skillFile);
        moduleByCanonicalPath.set(normCanon, skillFile);
        for (const refPath of mod.references) {
          const normRef = refPath.split(path.sep).join("/");
          if (!sharedRefMap.has(normRef)) {
            sharedRefMap.set(
              normRef,
              `.agents/skills/${dirName}/references/${path.basename(normRef)}`
            );
          }
        }
      }
    }

    let aggregateAlwaysOnChars = 0;

    for (const mod of selectedModules) {
      const absSource = path.join(frameworkRoot, mod.filePath);
      const raw = fs.readFileSync(absSource, "utf8");
      const fm = extractFrontmatter(raw);
      const parsedFm = fm ? (parseYaml(fm.rawYaml) as Record<string, unknown>) : {};
      const body = (fm ? fm.body : raw).trimStart();

      if (mod.kind === "rule") {
        const agyAdapter = (
          parsedFm.adapters as { antigravity?: { activation?: string; globs?: string } } | undefined
        )?.antigravity;
        const trigger = agyAdapter?.activation ?? (mod.alwaysOn ? "always_on" : "model_decision");

        if (!VALID_ANTIGRAVITY_TRIGGERS.has(trigger)) {
          throw new Error(
            `Unsupported Antigravity rule trigger "${trigger}" in canonical rule "${mod.id}".`
          );
        }
        if (trigger === "glob" && (!agyAdapter?.globs || typeof agyAdapter.globs !== "string")) {
          throw new Error(
            `Antigravity rule "${mod.id}" uses trigger "glob" without a valid "globs" pattern.`
          );
        }

        const emittedRelPath = moduleByCanonicalPath.get(mod.filePath.split(path.sep).join("/"))!;
        const rewrittenBody = rewriteCanonicalLinks(
          body,
          mod,
          emittedRelPath,
          moduleByCanonicalPath,
          new Map(),
          sharedRefMap
        );

        const fmLines = [
          "---",
          `trigger: ${trigger}`,
          ...(trigger === "glob" && agyAdapter?.globs
            ? [`globs: ${JSON.stringify(agyAdapter.globs)}`]
            : []),
          `description: ${JSON.stringify(mod.description.slice(0, MAX_SKILL_DESC_LEN))}`,
          "---",
        ];

        const content = [
          ...fmLines,
          "",
          `<!-- creatiq-source: ${mod.id} (${mod.filePath}) v${mod.version} -->`,
          rewrittenBody.trimEnd(),
          "",
        ].join("\n");

        if (content.length > MAX_RULE_CHARS_WARNING) {
          warnings.push(
            `Rule "${emittedRelPath}" is ${content.length} chars (exceeds ${MAX_RULE_CHARS_WARNING} char guideline); Antigravity may apply context budgeting.`
          );
        }
        if (trigger === "always_on") {
          aggregateAlwaysOnChars += content.length;
        }

        emissions.push({
          relativePath: emittedRelPath,
          mode: "managed-file",
          content,
          sourceModuleId: mod.id,
          description: `Antigravity rule (${trigger}) from ${mod.id}`,
        });
      } else {
        const dirName = getEmittedSkillDirName(mod);
        const emittedRelPath = `.agents/skills/${dirName}/SKILL.md`;
        const desc = mod.description.trim();
        if (!desc || desc.length > MAX_SKILL_DESC_LEN) {
          throw new Error(
            `Skill "${mod.id}" description must be 1-${MAX_SKILL_DESC_LEN} characters.`
          );
        }

        // Bundle declared references into .agents/skills/<dirName>/references/
        const bundledRefMap = new Map<string, string>();
        for (const refPath of mod.references) {
          const normRef = refPath.split(path.sep).join("/");
          const absRef = path.join(frameworkRoot, normRef);
          if (!fs.existsSync(absRef)) {
            throw new Error(`Missing canonical reference "${normRef}" for "${mod.id}".`);
          }
          const refTargetRel = `.agents/skills/${dirName}/references/${path.basename(normRef)}`;
          bundledRefMap.set(normRef, refTargetRel);
          const refContent = fs.readFileSync(absRef, "utf8");
          emissions.push({
            relativePath: refTargetRel,
            mode: "managed-file",
            content: refContent,
            sourceModuleId: mod.id,
            description: `Supporting reference for ${dirName} from ${normRef}`,
          });
        }

        const rewrittenBody = rewriteCanonicalLinks(
          body,
          mod,
          emittedRelPath,
          moduleByCanonicalPath,
          bundledRefMap,
          sharedRefMap
        );

        const content = [
          "---",
          `name: ${dirName}`,
          `description: ${JSON.stringify(desc)}`,
          "---",
          "",
          `<!-- creatiq-source: ${mod.id} (${mod.filePath}) v${mod.version} -->`,
          rewrittenBody.trimEnd(),
          "",
        ].join("\n");

        emissions.push({
          relativePath: emittedRelPath,
          mode: "managed-file",
          content,
          sourceModuleId: mod.id,
          description: `Antigravity ${mod.kind} bundle from ${mod.id}`,
        });
      }
    }

    if (aggregateAlwaysOnChars > MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING) {
      warnings.push(
        `Aggregate always_on rules total ${aggregateAlwaysOnChars} chars (exceeds ${MAX_AGGREGATE_ALWAYS_ON_CHARS_WARNING} char guideline); consider converting non-critical rules to model_decision.`
      );
    }

    return {
      target: "antigravity",
      verifiedSource:
        "https://antigravity.google/docs/rules/, https://antigravity.google/docs/skills, https://antigravity.google/docs/migration/workflows-to-skills/, https://agentskills.io/",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "Legacy .agents/workflows/ is deprecated; workflows are projected as .agents/skills/creatiq-workflow-*/SKILL.md.",
        "Runtime skill/rule activation telemetry is not exposed by host CLI.",
        "Executable scripts are never emitted automatically.",
      ],
      warnings,
    };
  },
};
