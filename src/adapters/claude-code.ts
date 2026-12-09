import fs from "node:fs";
import path from "node:path";
import { extractFrontmatter } from "../validator/index.js";
import type { CanonicalModule } from "../skills/index.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

function slugifyId(id: string): string {
  return id.replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

export const claudeCodeEmitter: AdapterEmitter = {
  target: "claude-code",
  emit(frameworkRoot, modules, selectedSkillIds) {
    const emissions: PlannedFileEmission[] = [];
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;
    const ruleSummaries: string[] = [];

    for (const mod of modules) {
      if (mod.kind === "rule") {
        ruleSummaries.push(`- **${mod.title}** (\`${mod.id}\`): ${mod.description}`);
        continue;
      }
      if (filterSet && !filterSet.has(mod.id)) {
        continue;
      }

      const raw = fs.readFileSync(path.join(frameworkRoot, mod.filePath), "utf8");
      const fm = extractFrontmatter(raw);
      const body = fm ? fm.body.trimStart() : raw;
      const slug = slugifyId(mod.id);
      const skillName = mod.kind === "workflow" ? `creatiq-workflow-${slug}` : `creatiq-${slug}`;

      const content = [
        "---",
        `name: ${skillName}`,
        `description: ${JSON.stringify(mod.description)}`,
        "---",
        "",
        body.trimEnd(),
        "",
      ].join("\n");

      emissions.push({
        relativePath: `.claude/skills/${skillName}/SKILL.md`,
        mode: "managed-file",
        content,
        sourceModuleId: mod.id,
        description: `Claude Code skill from ${mod.id}`,
      });
    }

    const claudeBlock = [
      "## CREATIQ Design & Creation Intelligence Rules",
      "",
      ...ruleSummaries,
      "",
      "Use `.claude/skills/creatiq-*` for specialist design, component, resource-governance, and verification procedures.",
    ].join("\n");

    emissions.push({
      relativePath: "CLAUDE.md",
      mode: "managed-block",
      blockId: "creatiq-core",
      content: claudeBlock,
      sourceModuleId: "creatiq/rules-bundle",
      description: "Managed CREATIQ rules block in CLAUDE.md (preserves existing user content)",
    });

    return {
      target: "claude-code",
      verifiedSource: "Official Claude Code Skills & CLAUDE.md documentation",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "Runtime skill activation telemetry is not exposed to external CLIs.",
      ],
    };
  },
};
