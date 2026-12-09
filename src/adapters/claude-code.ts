import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import type { CanonicalModule } from "../skills/index.js";
import { MAX_SKILL_DESC_LEN, MAX_SKILL_NAME_LEN, SKILL_NAME_RE } from "./antigravity.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

export function toClaudeSlug(id: string): string {
  const slug = id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, 48).replace(/-+$/g, "");
}

function getEmittedClaudeSkillName(mod: CanonicalModule): string {
  const slug = toClaudeSlug(mod.id);
  const name = mod.kind === "workflow" ? `creatiq-workflow-${slug}` : `creatiq-${slug}`;
  if (name.length > MAX_SKILL_NAME_LEN || !SKILL_NAME_RE.test(name)) {
    throw new Error(`Invalid generated Claude Code skill name "${name}" from "${mod.id}".`);
  }
  return name;
}

function rewriteClaudeLinks(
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

export const claudeCodeEmitter: AdapterEmitter = {
  target: "claude-code",
  emit(frameworkRoot, modules, selectedSkillIds) {
    const emissions: PlannedFileEmission[] = [];
    const warnings: string[] = [];
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;

    const selectedModules = modules.filter(
      (mod) => mod.kind === "rule" || !filterSet || filterSet.has(mod.id)
    );

    const moduleByCanonicalPath = new Map<string, string>();
    const sharedRefMap = new Map<string, string>();
    const seenPaths = new Set<string>();

    for (const mod of selectedModules) {
      const normCanon = mod.filePath.split(path.sep).join("/");
      if (mod.kind === "rule") {
        const rulePath = `.claude/rules/creatiq-${toClaudeSlug(mod.id)}.md`;
        if (seenPaths.has(rulePath)) {
          throw new Error(`Claude Code rule collision on "${rulePath}".`);
        }
        seenPaths.add(rulePath);
        moduleByCanonicalPath.set(normCanon, rulePath);
      } else {
        const skillName = getEmittedClaudeSkillName(mod);
        const skillPath = `.claude/skills/${skillName}/SKILL.md`;
        if (seenPaths.has(skillPath)) {
          throw new Error(`Claude Code skill collision on "${skillPath}".`);
        }
        seenPaths.add(skillPath);
        moduleByCanonicalPath.set(normCanon, skillPath);
        for (const refPath of mod.references) {
          const normRef = refPath.split(path.sep).join("/");
          if (!sharedRefMap.has(normRef)) {
            sharedRefMap.set(
              normRef,
              `.claude/skills/${skillName}/references/${path.basename(normRef)}`
            );
          }
        }
      }
    }

    const ruleIndexLines: string[] = [];

    for (const mod of selectedModules) {
      const raw = fs.readFileSync(path.join(frameworkRoot, mod.filePath), "utf8");
      const fm = extractFrontmatter(raw);
      const parsedFm = fm ? (parseYaml(fm.rawYaml) as Record<string, unknown>) : {};
      const body = (fm ? fm.body : raw).trimStart();
      const claudeCfg = (
        parsedFm.adapters as
          | {
              claude_code?: {
                paths?: unknown;
                disable_model_invocation?: unknown;
              };
            }
          | undefined
      )?.claude_code;

      if (mod.kind === "rule") {
        const emittedRelPath = moduleByCanonicalPath.get(mod.filePath.split(path.sep).join("/"))!;
        const fmLines: string[] = [];

        if (claudeCfg?.paths !== undefined) {
          if (
            !Array.isArray(claudeCfg.paths) ||
            claudeCfg.paths.length === 0 ||
            claudeCfg.paths.some((p) => typeof p !== "string" || !p.trim())
          ) {
            throw new Error(
              `Invalid Claude Code "paths" frontmatter on rule "${mod.id}": expected non-empty array of glob strings.`
            );
          }
          fmLines.push("---", "paths:");
          for (const p of claudeCfg.paths as string[]) {
            fmLines.push(`  - ${JSON.stringify(p)}`);
          }
          fmLines.push("---");
        }

        const rewrittenBody = rewriteClaudeLinks(
          body,
          mod,
          emittedRelPath,
          moduleByCanonicalPath,
          new Map(),
          sharedRefMap
        );

        const content = [
          ...fmLines,
          ...(fmLines.length > 0 ? [""] : []),
          `<!-- creatiq-source: ${mod.id} (${mod.filePath}) v${mod.version} -->`,
          rewrittenBody.trimEnd(),
          "",
        ].join("\n");

        emissions.push({
          relativePath: emittedRelPath,
          mode: "managed-file",
          content,
          sourceModuleId: mod.id,
          description: `Claude Code rule from ${mod.id}`,
        });

        ruleIndexLines.push(`- \`${emittedRelPath}\` — ${mod.title}`);
        continue;
      }

      const skillName = getEmittedClaudeSkillName(mod);
      const emittedRelPath = `.claude/skills/${skillName}/SKILL.md`;
      const desc = mod.description.trim();
      if (!desc || desc.length > MAX_SKILL_DESC_LEN) {
        throw new Error(
          `Skill "${mod.id}" description must be 1-${MAX_SKILL_DESC_LEN} characters.`
        );
      }

      if (
        claudeCfg?.disable_model_invocation !== undefined &&
        typeof claudeCfg.disable_model_invocation !== "boolean"
      ) {
        throw new Error(
          `Invalid "disable_model_invocation" on "${mod.id}": expected boolean.`
        );
      }

      const bundledRefMap = new Map<string, string>();
      for (const refPath of mod.references) {
        const normRef = refPath.split(path.sep).join("/");
        const absRef = path.join(frameworkRoot, normRef);
        if (!fs.existsSync(absRef)) {
          throw new Error(`Missing canonical reference "${normRef}" for "${mod.id}".`);
        }
        const refTargetRel = `.claude/skills/${skillName}/references/${path.basename(normRef)}`;
        bundledRefMap.set(normRef, refTargetRel);
        emissions.push({
          relativePath: refTargetRel,
          mode: "managed-file",
          content: fs.readFileSync(absRef, "utf8"),
          sourceModuleId: mod.id,
          description: `Supporting reference for ${skillName} from ${normRef}`,
        });
      }

      const rewrittenBody = rewriteClaudeLinks(
        body,
        mod,
        emittedRelPath,
        moduleByCanonicalPath,
        bundledRefMap,
        sharedRefMap
      );

      const skillFmLines = [
        "---",
        `name: ${skillName}`,
        `description: ${JSON.stringify(desc)}`,
        ...(claudeCfg?.disable_model_invocation === true
          ? ["disable-model-invocation: true"]
          : []),
        "---",
      ];

      const content = [
        ...skillFmLines,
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
        description: `Claude Code ${mod.kind} bundle from ${mod.id}`,
      });
    }

    // Concise CLAUDE.md index block (avoids duplicating full rule bodies in root CLAUDE.md)
    const claudeBlock = [
      "## CREATIQ Design & Creation Intelligence",
      "",
      "Rules live in `.claude/rules/creatiq-*.md` and specialist skills/workflows live in `.claude/skills/creatiq-*/SKILL.md`:",
      ...ruleIndexLines,
    ].join("\n");

    emissions.push({
      relativePath: "CLAUDE.md",
      mode: "managed-block",
      blockId: "creatiq-core",
      content: claudeBlock,
      sourceModuleId: "creatiq/claude-index",
      description: "Concise CREATIQ index block in CLAUDE.md (preserves existing user content)",
    });

    return {
      target: "claude-code",
      verifiedSource:
        "https://code.claude.com/docs/en/memory, https://code.claude.com/docs/en/skills, https://code.claude.com/docs/en/settings, https://agentskills.io/",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "Hooks and .claude/settings.json are intentionally not generated in Phase 3B.",
        "Runtime skill/rule activation telemetry is not exposed to external CLIs.",
      ],
      warnings,
    };
  },
};
