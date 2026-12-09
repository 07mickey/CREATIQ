# CREATIQ Agent Adapter Capability Matrix

This matrix documents how CREATIQ's canonical core (`core/`, `workflows/`) maps to each supported coding agent's **verified native conventions**, without duplicating domain knowledge.

## 1. Supported v0.1 Targets

| Capability | `AGENTS.md` (Universal) | Antigravity (`.agents/`) | Claude Code (`.claude/`) |
| :--- | :--- | :--- | :--- |
| **Always-on Rules** | Inline summary in project-root `AGENTS.md` | Native `.agents/rules/*.md` (`activation: always_on` / `GEMINI.md` / `AGENTS.md`) | Managed `<!-- CREATIQ:START -->` block in `CLAUDE.md` (interactive confirmation if file exists) |
| **On-Demand Skills** | Relative links from `AGENTS.md` to `core/skills/*/SKILL.md` | Native `.agents/skills/<name>/SKILL.md` (progressive disclosure via name + description) | Native `.claude/skills/<skill-name>/SKILL.md` (Agent Skills standard; progressive disclosure) |
| **Supporting References** | Relative links to `core/references/*.md` | Skill-local `references/` or relative links to `core/references/` | Skill-local `references/` inside `.claude/skills/<skill-name>/references/` |
| **Workflows** | Inline summary + links to `workflows/*.md` | Projected as skills under `.agents/skills/creatiq-workflow-<name>/SKILL.md` *(do not assume `.agents/workflows/` auto-discovery)* | Projected as skills under `.claude/skills/creatiq-workflow-<name>/SKILL.md` (invocable via `/creatiq-workflow-<name>` or model-selected) |
| **Manual / Zero-CLI Usage** | Copy or reference `core/INDEX.md` directly | Copy skills/rules or reference `core/` | Copy skills or reference `core/` |
| **Activation Telemetry** | None (report `unknown`) | None exposed to external CLI (report `unknown`) | None exposed to external CLI (report `unknown`) |

## 2. Non-Destructive Merge Policy
- Existing `CLAUDE.md`, `AGENTS.md`, or other user-authored instruction files **must never be overwritten silently**.
- Phase 2 `creatiq init` will inspect existing files, display planned changes, and request interactive confirmation before inserting or updating a `<!-- CREATIQ:START --> ... <!-- CREATIQ:END -->` block.
- If the user declines, the existing file remains untouched.
