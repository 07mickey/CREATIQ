# Claude Code Native Integration Mapping

**Verification Date:** `2026-12-09`
**Official Sources:**
- Memory & Rules (`.claude/rules/`, `CLAUDE.md`): https://code.claude.com/docs/en/memory
- Agent Skills (`.claude/skills/`): https://code.claude.com/docs/en/skills
- Settings & Hooks (`.claude/settings.json`): https://code.claude.com/docs/en/settings
- Open Agent Skills Standard: https://agentskills.io/

---

## 1. Canonical-to-Claude Code Mapping

| Canonical CREATIQ Artifact | Native Claude Code Path | Frontmatter / Format | Notes |
| :--- | :--- | :--- | :--- |
| `core/rules/<name>.md` | `.claude/rules/creatiq-rule-<name>.md` | Optional `paths: [...]` glob array | Rules without `paths` load at session start; rules with `paths` load lazily on matching files. |
| `core/skills/<name>/SKILL.md` | `.claude/skills/creatiq-<domain>-<name>/SKILL.md` | `name`, `description`, optional `disable-model-invocation: true` | Progressive disclosure; supporting `references/` bundled inside the skill directory. |
| `workflows/<name>.md` | `.claude/skills/creatiq-workflow-<name>/SKILL.md` | Same `SKILL.md` standard | Invocable via `/creatiq-workflow-<name>` or model intent matching. |
| `CLAUDE.md` | Root `CLAUDE.md` (managed block) | `<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->` | Concise index only (does not duplicate full rule bodies). Existing `CLAUDE.md` requires explicit `--confirm-merge`. |
| `.claude/settings.json` / `~/.claude/` | *Not modified* | N/A | Hooks and global user config are intentionally untouched. |

---

## 2. Limitations & Runtime Notes

- Memory/rule files are treated by Claude Code as **context**, not hard security enforcement boundaries.
- Runtime verification in `claude` CLI is `NOT_VERIFIED` when the `claude` CLI binary is not installed in the test environment.
