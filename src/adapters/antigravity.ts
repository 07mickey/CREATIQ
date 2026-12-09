import fs from "node:fs";
import path from "node:path";
import { extractFrontmatter } from "../validator/index.js";
import type { CanonicalModule } from "../skills/index.js";
import type { AdapterEmitter, AdapterEmissionResult, PlannedFileEmission } from "./types.js";

function slugifyId(id: string): string {
  return id.replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

export const antigravityEmitter: AdapterEmitter = {
  target: "antigravity",
  emit(frameworkRoot, modules, selectedSkillIds) {
    const emissions: PlannedFileEmission[] = [];
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;

    for (const mod of modules) {
      if (mod.kind !== "rule" && filterSet && !filterSet.has(mod.id)) {
        continue;
      }

      const raw = fs.readFileSync(path.join(frameworkRoot, mod.filePath), "utf8");
      const fm = extractFrontmatter(raw);
      const body = fm ? fm.body.trimStart() : raw;
      const slug = slugifyId(mod.id);

      if (mod.kind === "rule") {
        const trigger = mod.alwaysOn ? "always_on" : "model_decision";
        const content = [
          "---",
          `trigger: ${trigger}`,
          `description: ${JSON.stringify(mod.description)}`,
          "---",
          "",
          body.trimEnd(),
          "",
        ].join("\n");

        emissions.push({
          relativePath: `.agents/rules/creatiq-${slug}.md`,
          mode: "managed-file",
          content,
          sourceModuleId: mod.id,
          description: `Antigravity rule (${trigger}) from ${mod.id}`,
        });
      } else {
        const dirName =
          mod.kind === "workflow" ? `creatiq-workflow-${slug}` : `creatiq-${slug}`;
        const content = [
          "---",
          `name: ${dirName}`,
          `description: ${JSON.stringify(mod.description)}`,
          "---",
          "",
          body.trimEnd(),
          "",
        ].join("\n");

        emissions.push({
          relativePath: `.agents/skills/${dirName}/SKILL.md`,
          mode: "managed-file",
          content,
          sourceModuleId: mod.id,
          description: `Antigravity skill from ${mod.id}`,
        });
      }
    }

    return {
      target: "antigravity",
      verifiedSource: "Antigravity Customization System Guide (agy-customizations/SKILL.md)",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "Workflows are projected as .agents/skills/creatiq-workflow-*/SKILL.md because .agents/workflows/ is not guaranteed to be auto-discovered.",
        "Runtime activation telemetry is not exposed by host CLI.",
      ],
    };
  },
};
