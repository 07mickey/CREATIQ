import type { CanonicalModule } from "../skills/index.js";
import type { AdapterEmitter, PlannedFileEmission } from "./types.js";

export const MAX_AGENTS_MD_BYTES_WARNING = 24 * 1024; // Conservative warning below Codex 32 KiB cap

export const agentsMdEmitter: AdapterEmitter = {
  target: "agents-md",
  emit(_frameworkRoot, modules, selectedSkillIds) {
    const filterSet = selectedSkillIds ? new Set(selectedSkillIds) : null;
    const warnings: string[] = [];

    const rules = modules
      .filter((m) => m.kind === "rule")
      .sort((a, b) => a.id.localeCompare(b.id));
    const skills = modules
      .filter((m) => m.kind === "skill" && (!filterSet || filterSet.has(m.id)))
      .sort((a, b) => a.id.localeCompare(b.id));
    const workflows = modules
      .filter((m) => m.kind === "workflow" && (!filterSet || filterSet.has(m.id)))
      .sort((a, b) => a.id.localeCompare(b.id));

    const lines: string[] = [
      `<!-- creatiq-source: canonical-core (rules=${rules.length}, skills=${skills.length}, workflows=${workflows.length}) -->`,
      "## CREATIQ Design & Creation Intelligence (Portable AGENTS.md)",
      "",
      "### Core Behavioral & Safety Rules",
      ...rules.map((r) => `- **${r.title}** (\`${r.id}\`): ${r.description}`),
      "",
      "### Governance & Resource Safety",
      "- Distinguish `browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, and `connect_account`.",
      "- Preserve `unknown` / `REQUIRES_REVIEW` states; user approval never overrides legal, access, or security prohibitions.",
      "- Never silently alter routes, auth guards, APIs, or business logic during UI redesigns.",
      "- Separate automated measurements, agent judgments, and human-reviewed design decisions.",
      "",
    ];

    if (workflows.length > 0) {
      lines.push("### Workflows (Canonical IDs)");
      for (const w of workflows) {
        lines.push(`- **${w.title}** (\`${w.id}\`): ${w.description}`);
      }
      lines.push("");
    }

    if (skills.length > 0) {
      lines.push("### Recommended Specialist Capabilities (Canonical IDs)");
      for (const s of skills) {
        lines.push(`- **${s.title}** (\`${s.id}\`): ${s.description}`);
      }
      lines.push("");
    }

    lines.push(
      "> Note: `AGENTS.md` is a portable instruction format. Agents that do not support native progressive skill discovery will not auto-load external skill directories from this file alone."
    );

    const content = lines.join("\n");
    const byteLen = Buffer.byteLength(content, "utf8");
    if (byteLen > MAX_AGENTS_MD_BYTES_WARNING) {
      warnings.push(
        `Emitted AGENTS.md block is ${byteLen} bytes (exceeds ${MAX_AGENTS_MD_BYTES_WARNING} byte guideline; Codex defaults to a 32 KiB total cap).`
      );
    }

    const emissions: PlannedFileEmission[] = [
      {
        relativePath: "AGENTS.md",
        mode: "managed-block",
        blockId: "creatiq-core",
        content,
        sourceModuleId: "creatiq/agents-md-bundle",
        description: "Portable managed CREATIQ block in AGENTS.md (preserves existing user content)",
      },
    ];

    return {
      target: "agents-md",
      verifiedSource:
        "https://agents.md/, https://developers.openai.com/codex/guides/agents-md/, https://docs.github.com/en/copilot, https://docs.cursor.com/",
      verifiedDate: "2026-12-09",
      emissions,
      unsupportedFeatures: [
        "AGENTS.md has no standardized progressive-disclosure skill directory; skills/workflows are summarized by canonical ID.",
        "Path-scoped glob rules and YAML frontmatter are not part of the portable AGENTS.md standard.",
        "Discovery, inheritance, and size limits vary across AGENTS.md-compatible coding agents.",
      ],
      warnings,
    };
  },
};
