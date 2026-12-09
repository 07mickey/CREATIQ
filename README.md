# CREATIQ
### Design and Creation Intelligence Framework

**Your coding agent already writes code. CREATIQ gives it design judgment, contract-preserving engineering discipline, and verifiable permission guardrails—without replacing the agent you already use.**

CREATIQ is an open-source, agent-independent framework built around **Agent-as-Runtime**. Instead of wrapping LLMs in another orchestrator or SaaS dashboard, CREATIQ equips existing coding agents (Antigravity, Claude Code, and `AGENTS.md`-compatible tools) with canonical design knowledge, phased workflows, a permission-governed resource catalog, and a crash-safe, non-destructive installer.

---

## Why CREATIQ Exists

AI coding agents are fast at generating UI code, yet they repeatedly fail at the things that make software cohesive, lawful, and safe to maintain:

- **Generic AI interfaces ("AI slop"):** Unmotivated gradients, identical 3-card grids, weak visual hierarchy, and decorative animations that ignore `prefers-reduced-motion`.
- **Broken redesigns:** Refactoring a UI while silently breaking routes, authentication guards, form field names, or API contracts.
- **License and terms blind spots:** Treating a publicly visible website, component snippet, or illustration as free to copy, automate, redistribute, or use for AI training.
- **Instruction fragmentation:** Duplicating and drifting rules across `.agents/`, `.claude/`, and `AGENTS.md`.
- **Unsafe workspace mutations:** Overwriting developer-authored instruction files or leaving half-written configurations behind on failure.

---

## The CREATIQ Approach: Agent-as-Runtime

CREATIQ does **not** run an LLM, call paid APIs, or replace your coding agent. Your coding agent remains the execution runtime; CREATIQ supplies the canonical intelligence, project inspection, governance checks, and native workspace projections.

```mermaid
flowchart LR
  Dev["Developer & Target Project"] --> Inspector["Project Inspector (src/inspector)"]
  Core["Canonical Core (core/, workflows/, catalog/)"] --> Planner["Planner & Governance (src/skills, src/resources, src/compiler)"]
  Inspector --> Planner
  Planner -->|"Preview Plan (Default)"| Review["Developer Review"]
  Planner -->|"Explicit Apply + Scoped Approvals"| Adapters["Native Adapters (src/adapters) & Safe Installer (src/installer)"]
  Adapters --> Agent["Host Coding Agent (Antigravity / Claude Code / AGENTS.md)"]
  Agent --> Dev
```

---

## What Makes CREATIQ Different?

- **Creation intelligence, not just rule syncing:** Pairs persistent behavioral rules with specialist design, component, engineering, and accessibility skills—usable manually as pure Markdown or via native adapters.
- **Contract-preserving redesigns:** Requires Project-Context Discovery and an explicit Preservation Contract before touching existing UI logic.
- **Four-gate resource governance:** Evaluates legal/license rights, website access, user approval, and technical security independently across eight distinct actions.
- **Crash-safe, non-destructive installation:** Uses exclusive project locks, a durable transaction journal (`PREPARED` → `APPLYING` → `COMMITTED`), `O_NOFOLLOW`/`O_EXCL` file safety, verified backups, and hash-checked rollback/recovery.
- **Agent independence:** One canonical Markdown + YAML source of truth projected into native agent formats without lock-in.

---

## Core Capabilities

### 1. Creation Intelligence (`core/`, `workflows/`)
- **6 Persistent Rules ([core/rules/](./core/rules/)):** `context-first`, `preservation-safety`, `anti-slop-design`, `honest-verification`, `resource-governance`, and `responsible-creation`.
- **10 Specialist Skills ([core/skills/](./core/skills/)):** `art-direction`, `layout-and-hierarchy`, `typography-and-color`, `component-evaluation`, `resource-evaluation`, `frontend-architecture`, `design-tokens-and-css`, `contract-preservation`, `design-critique`, and `accessibility-audit`.
- **4 Phased Workflows ([workflows/](./workflows/)):** `discover-context`, `create-interface`, `audit-website`, and `redesign-preserve`.
- **4 Shared References ([core/references/](./core/references/)):** WCAG 2.1 AA checklist, license/terms matrix, generic-AI anti-patterns, and state data models.

### 2. Resource Intelligence & Governance (`catalog/`, `src/resources/`)
CREATIQ classifies external resources by actual capability (`npm-package`, `cli-registry`, `copy-paste-snippet`, `visual-reference-only`, `static-asset-generator`, `asset-pack`, `token-generator`, `hosted-sdk`) rather than treating every site as a component library.

Every resource action—`browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, `connect_account`—is evaluated across **four independent governance gates** (with framework compatibility assessed separately as `COMPATIBLE | INCOMPATIBLE | UNKNOWN`):

| Gate | Question |
| :--- | :--- |
| **Legal Permission** | Does the verified license or terms permit this specific action? |
| **Access Permission** | Is the resource legitimately accessible without bypassing auth, paywalls, or anti-automation rules? |
| **User Approval** | Has the user granted an explicit approval scoped to `(resourceId, action, version, targetProject, environment)`? |
| **Technical Security** | Has the action received an explicit security assessment, or is its risk still unverified? |

- **Fail-safe verdicts:** `ALLOWED`, `REQUIRES_REVIEW`, `APPROVAL_REQUIRED`, or `DENIED`.
- **Honest security status:** CREATIQ does not currently run a vulnerability or install-script scanner. Mutating/code-acquisition actions remain `REQUIRES_REVIEW` until a user explicitly attests to a manual review with `approvals grant --security-reviewed`; this is not represented as an automated scan.
- **Strict precedence:** User approval **never** overrides a legal denial, access restriction, or security failure. Unverified or unknown licenses remain `REQUIRES_REVIEW`.

### 3. Native Agent Integrations (`src/adapters/`, `adapters/`)
- **Antigravity ([mapping.md](./adapters/antigravity/mapping.md)):** Emits `.agents/rules/creatiq-*.md` (`always_on`, `model_decision`, `glob` + `globs`, `manual`), `.agents/skills/creatiq-*/SKILL.md` with bundled `references/`, and workflows projected as skills.
- **Claude Code ([mapping.md](./adapters/claude-code/mapping.md)):** Emits `.claude/rules/creatiq-*.md` (supporting `paths:`), `.claude/skills/creatiq-*/SKILL.md` (supporting `disable-model-invocation` & bundled `references/`), and a concise managed index block in `CLAUDE.md`.
- **Portable `AGENTS.md` ([mapping.md](./adapters/agents-md/mapping.md)):** Emits a deterministic, frontmatter-free managed block in `AGENTS.md` with core rules, governance principles, and canonical skill/workflow IDs.

### 4. Safe, Non-Destructive Installation (`src/installer/`)
- **Preview-first:** `creatiq install` defaults to `--plan` (zero filesystem writes).
- **Preservation:** User-owned files and content outside `<!-- BEGIN CREATIQ MANAGED BLOCK: creatiq-core -->` markers are preserved; merging into existing `CLAUDE.md` or `AGENTS.md` requires `--confirm-merge`.
- **Backup, Rollback & Recovery:** Creates SHA-256-verified backups in `.creatiq/backups/` before edits, maintains an exclusive `.creatiq/install.lock`, journals transactions (`PREPARED` → `APPLYING` → `COMMITTED`), recovers interrupted runs via `--recover`, and refuses to overwrite post-install user edits during `--rollback`.

---

## Architecture Overview

```mermaid
flowchart TD
  CLI["CLI (src/cli/index.ts)"] --> Validator["Schema & Link Validator (src/validator)"]
  CLI --> Inspector["Project Inspector (src/inspector)"]
  CLI --> Compiler["Planner & Adapter Detection (src/compiler)"]
  CLI --> Installer["Safe Installer (src/installer)"]

  Inspector --> TechCat["catalog/technologies/"]
  Compiler --> Inspector
  Compiler --> Skills["Skill Intelligence (src/skills)"]
  Compiler --> Resources["Resource Governance (src/resources)"]
  Skills --> Core["core/ & workflows/"]
  Resources --> ResCat["catalog/resources/"]

  Installer --> Compiler
  Installer --> Adapters["Native Adapters (src/adapters)"]
  Adapters --> Core
```

---

## Supported Agents & Compatibility

Statuses follow [adapters/compatibility-matrix.md](./adapters/compatibility-matrix.md):
- **`VERIFIED`**: Confirmed in automated tests and/or live CLI execution.
- **`DOCUMENTED`**: Confirmed in official vendor documentation; static output validated, runtime not yet executed here.
- **`PARTIAL`**: Core instructions work via `AGENTS.md`; native progressive skills/globs are unavailable or separate.
- **`NOT_VERIFIED`**: Target runtime was not available or not executed in this environment.
- **`UNKNOWN`**: Insufficient official evidence.

| Agent | Instruction / Rule Support | Skill & Reference Discovery | Adapter Status | Runtime Verification |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity** | `.agents/rules/*.md` (`DOCUMENTED`) | `.agents/skills/*/SKILL.md` + `references/` (`DOCUMENTED`) | Native `antigravity` adapter | `VERIFIED` (CLI 1.4.10) / `NOT_VERIFIED` (App UI) |
| **Claude Code** | `.claude/rules/*.md` + `CLAUDE.md` (`DOCUMENTED`) | `.claude/skills/*/SKILL.md` + `references/` (`DOCUMENTED`) | Native `claude-code` adapter | `NOT_VERIFIED` (`claude` CLI not installed locally) |
| **OpenAI Codex** | `AGENTS.md`, `AGENTS.override.md` (`DOCUMENTED`, 32 KiB cap) | `PARTIAL` (summarized by ID) | Portable `agents-md` adapter | `NOT_VERIFIED` |
| **GitHub Copilot** | `AGENTS.md`, `.github/copilot-instructions.md` (`DOCUMENTED`) | `PARTIAL` (via `AGENTS.md`) | Portable `agents-md` adapter | `NOT_VERIFIED` |
| **Cursor** | `AGENTS.md` plain Markdown (`DOCUMENTED`) | `PARTIAL` (via `AGENTS.md`; native `.mdc` deferred) | Portable `agents-md` adapter | `NOT_VERIFIED` |
| **Gemini CLI** | `GEMINI.md` default; `AGENTS.md` via `contextFileName` (`PARTIAL`) | `PARTIAL` (via context file) | Portable `agents-md` adapter | `NOT_VERIFIED` |
| **OpenCode** | `UNKNOWN` | `UNKNOWN` | Portable `agents-md` (if supported) | `NOT_VERIFIED` |

---

## Installation & Quick Start

CREATIQ is currently used from a local clone (it is not published to npm yet). Its canonical knowledge in `core/` and `workflows/` can also be read directly with zero runtime dependencies. For a step-by-step beginner walkthrough using the disposable [examples/starter-app/](./examples/starter-app/) fixture, see [docs/getting-started.md](./docs/getting-started.md).

### Prerequisites
- **Node.js** `>= 20.0.0` (verified on `v24.21.0`)
- **npm** (verified on `11.19.0`)

### Setup, Build & Verify

```bash
git clone https://github.com/07mickey/CREATIQ.git
cd CREATIQ
npm install
npm run build
npm test
npm run validate
```

### Safe Preview & Installation Workflow (Isolated Example)

Always preview before applying changes to a target project:

```bash
# 1. Inspect a target project (read-only)
node dist/src/cli/index.js inspect /path/to/your-project

# 2. Preview an execution plan (read-only)
node dist/src/cli/index.js plan /path/to/your-project --task create

# 3. Preview an Antigravity adapter installation (read-only default)
node dist/src/cli/index.js install /path/to/your-project --target antigravity --task create

# 4. Apply the adapter installation into a disposable test directory
mkdir -p /tmp/creatiq-demo && printf '{"name":"demo"}\n' > /tmp/creatiq-demo/package.json
node dist/src/cli/index.js install /tmp/creatiq-demo --target antigravity --task create --apply

# 5. Check state, uninstall (preview first), or roll back
node dist/src/cli/index.js install /tmp/creatiq-demo --status
node dist/src/cli/index.js uninstall /tmp/creatiq-demo
node dist/src/cli/index.js uninstall /tmp/creatiq-demo --confirm
```

---

## CLI Reference

All commands run via `node dist/src/cli/index.js <command>` and support `--json`:

| Command | Purpose | Key Flags | Writes Files? |
| :--- | :--- | :--- | :--- |
| `validate` | Validate canonical YAML frontmatter, catalog schemas, and internal Markdown links | `--json` | No |
| `inspect [path]` | Run Project-Context Discovery & 4-layer technology detection | `--json` | No |
| `plan [path]` | Generate a preview-only execution plan (skills, 8-action governance, policy) | `--task create\|audit\|redesign\|general`, `--json` | No |
| `skills list [path]` | List canonical modules with `installed` and `activated` (`unknown`) states | `--json` | No |
| `resources list` | List cataloged external resources and their verification status | `--category <cat>`, `--json` | No |
| `resources search <query>` | Search cataloged resources by keyword or framework | `--category <cat>`, `--json` | No |
| `resources check <id>` | Evaluate governance gates for a resource action | `--action <action>`, `--all-actions`, `--json` | No |
| `install [path]` | Preview (`--plan`), apply (`--apply`), inspect state (`--status`), recover (`--recover`), or roll back (`--rollback <op-id>`) | `--target antigravity\|claude-code\|agents-md`, `--resource <id>`, `--confirm-merge`, `--json` | Only with `--apply`, `--recover`, or `--rollback` |
| `uninstall [path]` | Preview (`default`) or safely remove CREATIQ-managed files and blocks (`--confirm`) | `--operation <op-id>`, `--confirm`, `--json` | Only with `--confirm` |
| `approvals list [path]` | List scoped approval records in `.creatiq/installation-state.json` | `--json` | No |
| `approvals grant [path]` | Record a scoped approval (blocks legal/access/security denials & `REQUIRES_REVIEW`) | `--resource <id>`, `--action <action>`, `--version <ver>`, `--env <env>`, `--expires <iso>`, `--confirm\|--reject`, `--json` | Yes (state file) |
| `approvals revoke [path] <id>` | Revoke an existing scoped approval record | `--json` | Yes (state file) |

> **Note:** Read-only commands (`validate`, `inspect`, `plan`, `resources check`, preview `install`, preview `uninstall`) never create or mutate `.creatiq/installation-state.json`.

---

## Project Structure

```text
CREATIQ/
├── core/                  # Agent-independent rules, specialist skills, shared references, and INDEX.md
├── workflows/             # Phased procedures (discover-context, create-interface, audit-website, redesign-preserve)
├── catalog/               # Declarative technology (5) and external resource (26) YAML descriptors
├── adapters/              # Cross-agent compatibility matrix, adapter architecture, and per-target mappings
├── src/
│   ├── cli/               # Command-line entrypoint and argument validation
│   ├── validator/         # YAML frontmatter, catalog schema, and internal Markdown link validator
│   ├── inspector/         # TypeScript AST import scanner and portable package-manager detector
│   ├── skills/            # Canonical skill catalog, dependency resolver, and context-based recommender
│   ├── resources/         # Resource catalog search and 4-gate, 8-action governance evaluator
│   ├── compiler/          # Adapter capability detector and preview-only execution planner
│   ├── adapters/          # Native emitters and static workspace validators (Antigravity, Claude Code, AGENTS.md)
│   └── installer/         # Project lock, scoped approvals, TOCTOU-safe file ops, journal, backup, and rollback
├── tests/                 # Automated unit, integration, security, crash-recovery, and schema tests (55 tests)
├── package.json           # Node.js >= 20 package config (runtime deps: typescript, yaml)
└── LICENSE                # Apache License 2.0
```

---

## Security & Responsible Resource Use

- **Containment & Symlink Safety:** Rejects path traversal, absolute paths, null bytes, unexpected file extensions, files over `1 MiB`, and symlinks anywhere in managed path chains (`O_NOFOLLOW` / `O_EXCL` on file operations).
- **Atomic State & Crash Recovery:** `.creatiq/installation-state.json` is written atomically, refuses to overwrite corrupted or unsupported-version state, and uses `.creatiq/install.lock` + a durable transaction journal (`PREPARED` → `APPLYING` → `COMMITTED`) to recover from mid-flight termination without overwriting developer edits.
- **Platform Limitations:** Pure Node.js cannot call Linux `openat2(RESOLVE_NO_SYMLINKS)`, leaving a narrow OS-level race window on parent-directory renames; `O_EXCL` lock semantics may vary on network filesystems (NFS/SMB); Windows is untested.

---

## Product Boundaries & FAQ

- **Is CREATIQ an AI model or LLM wrapper?** No. Your existing coding agent supplies the model and execution runtime; CREATIQ provides design intelligence, governance, and native adapters.
- **Is CREATIQ fully automatic?** No. Previewing plans, reviewing licenses, and granting Level 3 approvals (`--confirm`) are intentional human-control boundaries.
- **Does CREATIQ include a 3D rendering engine?** No. When a project genuinely needs 3D, CREATIQ points to external libraries such as `threejs` through its normal compatibility and governance gates.
- **Does CREATIQ guarantee perfect visual output?** No. It guides agent decisions and catches common anti-patterns; reproducible A/B benchmarks are defined in [evals/](./evals/) (currently `NOT_RUN`).

---

## Current Limitations

- **Unverified catalog entries:** `8` of `26` resources (`shadcn-ui`, `react-bits`, `motion`, `animejs`, `haikei`, `undraw`, `threejs`, `ui-ux-pro-max`) are verified; `18` remain `unverified` (`REQUIRES_REVIEW`).
- **Runtime verification gaps:** Antigravity CLI (`1.4.10`) was manually verified; Antigravity App UI, Claude Code, Codex, Copilot, Cursor, Gemini CLI, and OpenCode remain `NOT_VERIFIED` at runtime.
- **Inspector scope:** AST source scanning supports JS/TS (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`) at a single project root; `.vue`/`.svelte` SFCs mark scans incomplete, monorepo sub-packages are not walked, and only 5 technology descriptors exist.
- **Package-manager installs:** Automatic `npm install` of external catalog packages is intentionally unsupported (preview-only).

---

## Roadmap

- **Available Today:** Canonical Core (`core/`, `workflows/`), 4-gate Resource Governance, TypeScript AST Inspector, Preview Planner, Crash-Safe Installer & Uninstaller (`install`, `uninstall`, `approvals grant|list|revoke`), and Native Adapters (`antigravity`, `claude-code`, `agents-md`).
- **Under Improvement (Next):** Verifying remaining high-priority catalog resources and live runtime verification on Claude Code / Codex.
- **Future Possibilities:** Monorepo workspace inspection, enriched design examples with empirical evaluations, and optional adapters (e.g., Cursor `.mdc`) or MCP exposure—only where justified by real usage.

---

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, resource verification rules, and security expectations once you have run `npm test` and `npm run validate` locally. Especially valuable areas:
- Verifying licenses, terms, and integration capabilities for `unverified` entries in `catalog/resources/`.
- Adding technology descriptors in `catalog/technologies/` or concrete before/after design examples in `core/skills/`.
- Improving test coverage for edge cases, monorepos, or cross-platform behavior.

See [CHANGELOG.md](./CHANGELOG.md) for release history (`v0.1.0-rc.0`).

---

## License

Licensed under the [Apache License 2.0](./LICENSE).

---

*CREATIQ does not ask developers to hand control to an opaque AI. It gives coding agents the design discipline, legal awareness, and safety boundaries to earn trust.*
