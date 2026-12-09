import type { CanonicalModule } from "../skills/index.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

export const agentsMdEmitter: AdapterEmitter = {
  target: "agents-md",
  emit(_frameworkRoot, modules, selectedSkillIds) {
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;
    const rules = modules.filter((m) => m.kind === "rule");
    const skills = modules.filter(
      (m) => m.kind !== "rule" && (!filterSet || filterSet.has(m.id))
    );

    const lines: string[] = [
      "## CREATIQ Design & Creation Intelligence",
      "",
      "### Persistent Rules",
      ...rules.map((r) => `- **${r.title}** (\`${r.id}\`): ${r.description}`),
      "",
      "### Available Workflows & Specialist Skills",
      ...skills.map((s) => `- **${s.title}** (\`${s.id}\`, \`${s.filePath}\`): ${s.description}`),
    ];

    const emissions: PlannedFileEmission[] = [
      {
        relativePath: "AGENTS.md",
        mode: "managed-block",
        blockId: "creatiq-core",
        content: lines.join("\n"),
        sourceModuleId: "creatiq/agents-md-bundle",
        description: "Managed CREATIQ block in AGENTS.md (preserves existing user content)",
      },
    ];

    return {
      target: "agents-md",
      verifiedSource: "Official AGENTS.md specification (agents.md / AAIF)",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "AGENTS.md has no standardized progressive-disclosure skill directory; skills are listed by reference.",
        "Behavior varies across AGENTS.md-compatible coding agents.",
      ],
    };
  },
};
