import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import type { CanonicalModule } from "../skills/index.js";
import {
  getEmittedSkillDirName,
  MAX_SKILL_DESC_LEN,
  rewriteCanonicalMarkdownLinks,
  toAdapterSlug,
} from "./shared.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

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
        const rulePath = `.claude/rules/creatiq-${toAdapterSlug(mod.id)}.md`;
        if (seenPaths.has(rulePath)) {
          throw new Error(`Claude Code rule collision on "${rulePath}".`);
        }
        seenPaths.add(rulePath);
        moduleByCanonicalPath.set(normCanon, rulePath);
      } else {
        const skillName = getEmittedSkillDirName(mod);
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

        const rewrittenBody = rewriteCanonicalMarkdownLinks(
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

      const skillName = getEmittedSkillDirName(mod);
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

      const rewrittenBody = rewriteCanonicalMarkdownLinks(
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
