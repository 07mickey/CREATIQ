# CREATIQ Cross-Agent Compatibility Matrix

**Verification Date:** `2026-12-09`

## 1. Status Definitions

- **`VERIFIED` (`RUNTIME_VERIFIED`)**: Confirmed in a live local session or automated end-to-end test against the target runtime.
- **`STATIC_VERIFIED`**: Generated adapter files pass CREATIQ's structural, frontmatter, and relative-link validators without live agent execution.
- **`DOCUMENTED`**: Confirmed in official vendor/standard documentation, not yet runtime-tested in this environment.
- **`PARTIAL`**: Some capabilities work while others are missing or require workarounds (explained below).
- **`NOT_VERIFIED`**: Target runtime was unavailable or not executed in this environment (`claude`, `codex`, `copilot`, `cursor`, `gemini`, `opencode` not installed/run here); does not imply unsupported.
- **`UNSUPPORTED`**: Confirmed unsupported by official documentation or architecture.
- **`UNKNOWN`**: Insufficient official evidence to classify.

> **Important:** `DOCUMENTED` does not mean runtime-tested. Presence of `AGENTS.md` in a repository never proves which coding agent is installed or active.

---

## 2. Agent-by-Agent Capability Matrix

| Agent | `AGENTS.md` / Instruction Support | Rule Support | Path-Scoped Rules | Skill Discovery | Supporting References | Workflow Support | Native Config / Adapter | Runtime Verification | Official Sources |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Antigravity** | `DOCUMENTED` (`AGENTS.md`, `GEMINI.md`) | `DOCUMENTED` (`.agents/rules/*.md`) | `DOCUMENTED` (`trigger: glob`) | `DOCUMENTED` (`.agents/skills/*/SKILL.md`) | `DOCUMENTED` (`references/`) | `PARTIAL` (projected as skills; legacy `.agents/workflows/` deprecated) | `VERIFIED` (`antigravity` adapter static + CLI 1.4.10) | `VERIFIED` (CLI 1.4.10) / `NOT_VERIFIED` (App UI) | `https://antigravity.google/docs/rules/`, `https://antigravity.google/docs/skills`, `https://antigravity.google/docs/migration/workflows-to-skills/` |
| **Claude Code** | `DOCUMENTED` (`CLAUDE.md`) | `DOCUMENTED` (`.claude/rules/*.md`) | `DOCUMENTED` (`paths: [...]`) | `DOCUMENTED` (`.claude/skills/*/SKILL.md`) | `DOCUMENTED` (`references/`) | `DOCUMENTED` (projected as skills) | `DOCUMENTED` (`claude-code` adapter static-verified) | `NOT_VERIFIED` (`claude` CLI not installed) | `https://code.claude.com/docs/en/memory`, `https://code.claude.com/docs/en/skills`, `https://code.claude.com/docs/en/settings` |
| **OpenAI Codex** | `DOCUMENTED` (`AGENTS.md`, `AGENTS.override.md`, 32 KiB default cap) | `PARTIAL` (via `AGENTS.md` hierarchy) | `UNSUPPORTED` in `AGENTS.md` | `UNKNOWN` | `PARTIAL` (manual file reads) | `PARTIAL` (summarized in `AGENTS.md`) | `PARTIAL` (via `agents-md` adapter) | `NOT_VERIFIED` (`codex` CLI not installed) | `https://developers.openai.com/codex/guides/agents-md/` |
| **GitHub Copilot** | `DOCUMENTED` (`AGENTS.md`, `.github/copilot-instructions.md`) | `DOCUMENTED` (`.github/instructions/*.instructions.md`) | `DOCUMENTED` (`applyTo` frontmatter) | `UNKNOWN` | `PARTIAL` (manual file reads) | `PARTIAL` (via `AGENTS.md`) | `PARTIAL` (via `agents-md` adapter) | `NOT_VERIFIED` (`gh copilot` not tested) | `https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot` |
| **Cursor** | `DOCUMENTED` (`AGENTS.md` plain Markdown) | `DOCUMENTED` (`.cursor/rules/*.mdc`) | `DOCUMENTED` (`globs` in `.mdc`) | `UNKNOWN` | `PARTIAL` (manual file reads) | `PARTIAL` (via `AGENTS.md`) | `PARTIAL` (via `agents-md` adapter; native `.mdc` deferred) | `NOT_VERIFIED` (`cursor` CLI not installed) | `https://docs.cursor.com/` |
| **Gemini CLI** | `PARTIAL` (defaults to `GEMINI.md`; `AGENTS.md` via `contextFileName`) | `PARTIAL` (hierarchical `GEMINI.md`) | `UNKNOWN` | `UNKNOWN` | `PARTIAL` (manual file reads) | `PARTIAL` (via context file) | `PARTIAL` (via `agents-md` when configured) | `NOT_VERIFIED` (`gemini` CLI not installed) | `https://geminicli.com/docs/` |
| **OpenCode** | `UNKNOWN` (not verified in this session) | `UNKNOWN` | `UNKNOWN` | `UNKNOWN` | `UNKNOWN` | `UNKNOWN` | `PARTIAL` (portable `AGENTS.md` if supported) | `NOT_VERIFIED` (`opencode` not installed) | `https://agents.md/` |

---

## 3. Discovery & Precedence Notes (Verified `2026-12-09`)

- **OpenAI Codex:** Walks from `~/.codex/` (`AGENTS.override.md` > `AGENTS.md`) down from Git root to CWD (at most 1 file per directory; deeper overrides earlier; 32 KiB default `project_doc_max_bytes` cap).
- **Cursor:** `AGENTS.md` is plain Markdown without frontmatter; `.cursor/rules/*.mdc` provides `alwaysApply`, `globs`, and `description`.
- **GitHub Copilot:** Supports `AGENTS.md`, `.github/copilot-instructions.md`, and `.github/instructions/*.instructions.md` (`applyTo`).
- **Gemini CLI:** Hierarchical `GEMINI.md` (`~/.gemini/GEMINI.md` -> root -> JIT subdirectories); supports `AGENTS.md` when `contextFileName` is configured.

---

## 4. Manual Runtime Verification Procedure (For Uninstalled Agents)

When a target agent CLI (`claude`, `codex`, `copilot`, `cursor`, `gemini`, `opencode`) becomes available:
1. Copy `examples/starter-app` to a disposable directory `/tmp/creatiq-rt-test`.
2. Install the target adapter: `node dist/src/cli/index.js install /tmp/creatiq-rt-test --target <claude-code|agents-md> --apply`.
3. Launch the target agent inside `/tmp/creatiq-rt-test` and ask it to list active skills/rules and evaluate `react-bits` vs. `magic-ui` for a new hero section.
4. Confirm the agent loads the emitted rules/skills, enforces `REQUIRES_REVIEW` on `magic-ui`, and respects `AGENTS.md` / `CLAUDE.md` boundaries without modifying global config.
