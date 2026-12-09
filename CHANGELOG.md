# Changelog

All notable changes to **CREATIQ** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0-rc.0] — Unreleased (Release Candidate)

### Added
- **Canonical Core (`core/`, `workflows/`):**
  - 6 canonical rules (`anti-slop-design`, `context-first`, `honest-verification`, `preservation-safety`, `resource-governance`, `responsible-creation`).
  - 10 canonical specialist skills (`accessibility-audit`, `art-direction`, `component-evaluation`, `contract-preservation`, `design-critique`, `design-tokens-and-css`, `frontend-architecture`, `layout-and-hierarchy`, `resource-evaluation`, `typography-and-color`).
  - 4 supporting reference guides (`generic-ai-antipatterns`, `license-and-terms-matrix`, `state-models`, `wcag-aa-checklist`).
  - 4 structured workflows (`audit-website`, `create-interface`, `discover-context`, `redesign-preserve`).
- **Resource & Technology Catalog (`catalog/`):**
  - 5 technology descriptors (`animejs`, `nextjs`, `nodejs`, `react`, `threejs`).
  - 26 external resource descriptors across 5 categories (`3d-maps`, `color-design-systems`, `component-libraries`, `inspiration`, `motion`, `visual-assets`).
  - 8 verified resources (`shadcn-ui`, `react-bits`, `motion`, `animejs`, `haikei`, `undraw`, `threejs`, `ui-ux-pro-max`) and 18 explicitly marked `unverified` (`REQUIRES_REVIEW`).
- **Project Inspector (`src/inspector/`):**
  - TypeScript AST-based JS/TS import/export/dynamic-import/`require()` scanning distinguishing `USAGE_DETECTED`, `TEST_USAGE_DETECTED`, `NO_USAGE_DETECTED_IN_SCANNED_FILES`, and `USAGE_UNKNOWN_OR_INCOMPLETE`.
  - Four-layer package-manager & dependency detection across `npm`, `pnpm`, `yarn`, and Yarn PnP (`unknown` when installation cannot be reliably established).
- **Resource Governance & Intelligence (`src/resources/`, `src/skills/`, `src/compiler/`):**
  - Independent evaluation across 8 actions (`browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, `connect_account`) and 4 independent gates (`legalPermission`, `accessPermission`, `userApproval`, `technicalSecurity`) with strict verdict precedence (`DENIED` > `REQUIRES_REVIEW` > `APPROVAL_REQUIRED` > `ALLOWED`).
  - Read-only preview execution planner (`plan`) and skill recommendation engine.
- **Crash-Safe Non-Destructive Installer & Uninstaller (`src/installer/`):**
  - Scoped approvals (`creatiq approvals grant|list|revoke`) bound to resource, action, version, project, and environment.
  - Project-level lock (`.creatiq/install.lock`), durable transaction journal (`PREPARED` → `APPLYING` → `COMMITTED`), SHA-256 backups, `O_NOFOLLOW`/`O_EXCL` containment checks, `--rollback`, `--recover`, and safe `uninstall` (refusing to delete user-modified managed files).
- **Native Agent Adapters (`src/adapters/`, `adapters/`):**
  - **Antigravity** (`.agents/rules/*.md`, `.agents/skills/<name>/SKILL.md` with bundled references; CLI `1.4.10` manually verified).
  - **Claude Code** (`.claude/rules/*.md`, `.claude/skills/<name>/SKILL.md`, interactive `CLAUDE.md` merge; static validation tested, live runtime `NOT_VERIFIED`).
  - **Portable `AGENTS.md`** (frontmatter-free managed block preserving user content; static validation tested, live runtime `NOT_VERIFIED`).
- **CLI & Validator (`src/cli/`, `src/validator/`):**
  - Commands: `validate`, `inspect`, `plan`, `skills list`, `resources list|search|check`, `approvals list|grant|revoke`, `install`, `uninstall`.
- **Documentation & Packaging:**
  - Comprehensive `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, Apache-2.0 `LICENSE`, and `npm pack` `"files"` allowlist.
