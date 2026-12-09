# CREATIQ Phase 1 Schema & Validation Specification

Full YAML/JSON schema execution (via standard libraries such as `yaml` + `zod` or `ajv`) is scheduled for **Phase 2** when `package.json` and TypeScript tooling are initialized.
During Phase 1, structural presence and internal Markdown link integrity are checked by [validate-structure.mjs](./validate-structure.mjs) with zero dependencies.

---

## 1. Canonical Module Frontmatter (`core/rules/*.md`, `core/skills/*/SKILL.md`, `workflows/*.md`)

Required fields:
- `id`: string (`<domain>/<slug>`, e.g. `rule/context-first`, `design/art-direction`, `workflow/create-interface`)
- `kind`: `"rule"` | `"skill"` | `"workflow"`
- `version`: semver string (`"0.1.0"`)
- `title`: non-empty string
- `description`: non-empty string
- `triggers`: array of strings
- `phases`: array of strings (`discover`, `plan`, `implement`, `audit`, `critique`, `verify`, `report`)
- `requires`: array of canonical IDs
- `references`: array of repo-relative paths
- `optional_tools`: array of capability strings
- `adapters`: object (`antigravity`, `claude_code` optional overrides)

---

## 2. Technology Descriptor Schema (`catalog/technologies/*.yaml`)

Required fields:
- `id`: string (`nodejs`, `react`, `nextjs`, `animejs`, `threejs`)
- `name`: string
- `category`: string
- `detection`: object (`runtime_commands` / `npm_packages` / `manifest_files` / `dependency_layouts` / `source_import_patterns`)
- `recommended_skills`: array of canonical skill IDs
- `notes`: string

---

## 3. Resource Descriptor Schema (`catalog/resources/<category>/*.yaml`)

Required fields:
- `id`: unique slug
- `name`: string
- `category`: `"component-libraries"` | `"motion"` | `"inspiration"` | `"visual-assets"` | `"color-design-systems"` | `"3d-maps"`
- `subcategory`: string
- `capability_class`: `"npm-package"` | `"npm-library"` | `"npm-engine"` | `"cli-registry"` | `"copy-paste-snippet"` | `"visual-reference-only"` | `"static-asset-generator"` | `"asset-pack"` | `"token-generator"` | `"hosted-sdk"`
- `official_url`: HTTPS URL
- `docs_url`: HTTPS URL
- `verification_status`: `"verified"` | `"partial"` | `"unverified"`
- `last_verified`: ISO date string or `null`
- `frameworks`: array of strings
- `access_methods`: `{ public_docs, api, mcp_server, cli }` (`true` | `false` | `unknown` | string)
- `integration_methods`: array of strings
- `licensing`: `{ type, attribution_required, redistribution_allowed, verification_note }`
- `pricing_and_account`: `{ free_tier, paid_features, account_required }`
- `requirements`: `{ dependencies, install_approval_required }`
- `quality_notes`: `{ accessibility, security, known_limitations }`

**Governance Validation Invariant (Phase 2 Enforcement):**
- If `verification_status` is `"unverified"`, or `licensing.type` is `"unknown"`, automated governance evaluation for `reuse`, `download`, `modify`, or `redistribute` **must** return `REQUIRES_REVIEW` (never `ALLOWED`).
