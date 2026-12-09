# Portable AGENTS.md Mapping

**Verification Date:** `2026-12-09`
**Official Sources:**
- Open Standard: https://agents.md/ (`https://github.com/agentsmd/agents.md`)
- OpenAI Codex: https://developers.openai.com/codex/guides/agents-md/
- GitHub Copilot: https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot
- Cursor: https://docs.cursor.com/
- Gemini CLI: https://geminicli.com/docs/

---

## 1. Canonical-to-Portable Mapping

| Canonical CREATIQ Artifact | Portable `AGENTS.md` Output | Notes |
| :--- | :--- | :--- |
| `core/rules/*.md` | Compact rule list inside `<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->` | Plain Markdown, no YAML frontmatter. |
| Governance & Safety Rules | Explicit 4-point Governance & Resource Safety section | Ensures action-specific verdicts and preservation rules are always visible. |
| `workflows/*.md` & `core/skills/*` | Compact canonical ID + description index | Avoids bloating `AGENTS.md` past Codex's 32 KiB limit; does not emit broken relative links into target repos. |
| `<!-- creatiq-source: ... -->` | Embedded inside managed block | Provides canonical traceability. |

---

## 2. Known Limitations
- `AGENTS.md` has no standardized progressive-disclosure skill directory or path-scoped `paths:`/`glob:` frontmatter.
- Agents without native skill discovery will not auto-load external `core/skills/` directories from `AGENTS.md` alone.
- Existing `AGENTS.md` files require explicit `--confirm-merge` confirmation before inserting the managed block.
