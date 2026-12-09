# Antigravity Native Integration Mapping

**Verification Date:** `2026-12-09`
**Official Sources:**
- Customization Discovery: https://antigravity.google/docs/customization-discovery/
- Rules: https://antigravity.google/docs/rules/
- Agent Skills: https://antigravity.google/docs/skills
- Workflows-to-Skills Migration: https://antigravity.google/docs/migration/workflows-to-skills/
- Open Agent Skills Standard: https://agentskills.io/

---

## 1. Canonical-to-Antigravity Mapping

| Canonical CREATIQ Artifact | Native Antigravity Path | Frontmatter / Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `core/rules/<name>.md` (`always_on`) | `.agents/rules/creatiq-rule-<name>.md` | `trigger: always_on`, `description` | Flat under `.agents/rules/`. Aggregate size warnings emitted if guidelines exceeded. |
| `core/rules/<name>.md` (`model_decision`) | `.agents/rules/creatiq-rule-<name>.md` | `trigger: model_decision`, `description` | Loaded on demand when task matches `description`. |
| `core/rules/<name>.md` (`glob`) | `.agents/rules/creatiq-rule-<name>.md` | `trigger: glob`, `globs`, `description` | Requires valid `globs` pattern on canonical rule. |
| `core/rules/<name>.md` (`manual`) | `.agents/rules/creatiq-rule-<name>.md` | `trigger: manual`, `description` | Activated only via explicit `@-mention`. |
| `core/skills/<name>/SKILL.md` | `.agents/skills/creatiq-<domain>-<name>/SKILL.md` | `name` (`<=64` chars, `[a-z0-9-]`, matches folder), `description` (`1..1024` chars) | Progressive disclosure. Supporting `references/` bundled inside skill folder. |
| `workflows/<name>.md` | `.agents/skills/creatiq-workflow-<name>/SKILL.md` | Same `SKILL.md` standard | Legacy `.agents/workflows/` is deprecated; workflows project as Agent Skill bundles. |
| `AGENTS.md` / `GEMINI.md` | *Not modified by Antigravity adapter* | N/A | Avoids duplicating `.agents/rules/` content. |

---

## 2. Surface Compatibility Matrix

| Capability | Antigravity App | Antigravity CLI | Antigravity IDE / Extensions | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Rules (`.agents/rules/`)** | Supported (workspace discovery) | `UNKNOWN` (not verified in this session) | Supported per docs | Verified via `agy-customizations` & `antigravity.google/docs/rules/` (`2026-12-09`) |
| **Skills (`.agents/skills/`)** | Supported (progressive disclosure) | `UNKNOWN` | Supported per docs | Verified via `agentskills.io` & `antigravity.google/docs/skills` (`2026-12-09`) |
| **Workflow Mapping** | Supported as Skills | `UNKNOWN` | Supported as Skills | Verified via `antigravity.google/docs/migration/workflows-to-skills/` (`2026-12-09`) |
| **Managed Configuration** | Workspace `.agents/` isolated from `~/.gemini/config/` | `UNKNOWN` | Workspace `.agents/` | Verified via `agy-customizations` (`2026-12-09`) |
| **Runtime Discovery** | `NOT_VERIFIED` in isolated fixture (no headless app runner) | `NOT_VERIFIED` | `NOT_VERIFIED` | Static conformance verified; live app activation requires manual session check |
