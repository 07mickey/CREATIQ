# CREATIQ Adapter Architecture

CREATIQ separates **canonical intelligence** from **agent-specific projection** so one knowledge base serves multiple coding agents without duplication or drift.

---

## 1. Shared Responsibilities (Installer & Core)
All three adapters (`antigravity`, `claude-code`, `agents-md`) share:
- **Canonical Sources:** `core/rules/`, `core/skills/`, `core/references/`, `workflows/`, `catalog/`.
- **Inspection & Planning:** `src/inspector/`, `src/skills/`, `src/resources/`, `src/compiler/`.
- **Non-Destructive Installer (`src/installer/`):**
  - Exclusive project lock (`.creatiq/install.lock`)
  - Durable transaction journal (`PREPARED -> APPLYING -> COMMITTED`)
  - TOCTOU & symlink-safe file writes (`O_NOFOLLOW`, `O_EXCL`, pre-hash check)
  - Verified backups (`.creatiq/backups/`) and hash-checked rollback/recovery
  - Managed-block conflict detection (`<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->`)
  - Scoped approvals and 4-gate resource governance

---

## 2. Agent-Specific Responsibilities (`src/adapters/`)
Each adapter owns **only** the target agent's native format, constraints, and static conformance rules:
- **Antigravity (`antigravity.ts`, `antigravity-validator.ts`):** Projects `.agents/rules/creatiq-*.md` (`always_on | model_decision | glob | manual`), `.agents/skills/creatiq-*/SKILL.md` with bundled `references/`, and size-budget warnings.
- **Claude Code (`claude-code.ts`, `claude-code-validator.ts`):** Projects `.claude/rules/creatiq-*.md` (with optional `paths: [...]`), `.claude/skills/creatiq-*/SKILL.md` (with `disable-model-invocation` & bundled `references/`), and a concise `CLAUDE.md` managed index block.
- **Portable `AGENTS.md` (`agents-md.ts`, `agents-md-validator.ts`):** Projects a compact, deterministic, frontmatter-free managed block into `AGENTS.md` with core safety/governance rules and canonical skill/workflow IDs, warning before Codex's 32 KiB cap.

---

## 3. Why This Boundary Exists
Agents differ fundamentally in discovery paths, frontmatter schemas, context caps, and skill bundling. Keeping projection logic isolated per adapter prevents lowest-common-denominator compromises while keeping the installer and governance engine 100% shared.
