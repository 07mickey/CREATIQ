# Contributing to CREATIQ

Thank you for your interest in contributing to **CREATIQ**!

CREATIQ follows an **Agent-as-Runtime** philosophy: the user's coding agent remains the execution runtime, while CREATIQ supplies canonical design intelligence, governance rules, specialist skills, workflows, and native agent adapters.

---

## Development Setup

Requirements:
- **Node.js** `>= 20.0.0`
- **npm**

```bash
git clone https://github.com/07mickey/CREATIQ.git
cd CREATIQ
npm install
npm test
npm run validate
```

All pull requests must pass:
- `npm test` (TypeScript build + full `node --test` suite)
- `npm run validate` (YAML schema, descriptor, and internal Markdown link checks)

---

## Where to Contribute

### 1. Verifying `unverified` Catalog Resources (`catalog/resources/`)
Currently, 18 of 26 external resources are marked `verification_status: unverified` (resulting in `REQUIRES_REVIEW` at runtime). To verify a resource:
1. Inspect the official website, terms of service, and repository `LICENSE` file directly.
2. Never assume public accessibility or "free" means commercial reuse or redistribution is permitted.
3. Update the YAML descriptor with exact `official_url`, `licensing.type`, `licensing.source_url`, `terms_url`, `actions_allowed`, `actions_restricted`, `verification_status: verified`, `verification_date`, and `verification_scope`.
4. Run `npm run validate` and `npm test`.

### 2. Adding or Refining Canonical Skills & Rules (`core/`)
- Keep canonical knowledge **agent-independent** (do not hardcode Antigravity-, Claude-, or Cursor-specific paths or frontmatter inside `core/`).
- Preserve concise, actionable guidance over monolithic prose.
- Add or update internal links carefully and verify with `npm run validate`.

### 3. Improving Adapters (`src/adapters/`, `adapters/`)
- Respect each agent's official native format and discovery rules.
- Never silently overwrite user-authored files (`CLAUDE.md`, `AGENTS.md`, `.agents/`, `.claude/`).
- Document verified vs. unverified runtime behavior honestly in `adapters/compatibility-matrix.md`.

### 4. Security & Safety Expectations
- All filesystem writes under `src/installer/` must stay contained within the approved project root, reject symlinks (`O_NOFOLLOW`), and preserve user modifications.
- Never bypass or weaken the four-gate governance precedence (`DENIED` > `REQUIRES_REVIEW` > `APPROVAL_REQUIRED` > `ALLOWED`).
- Never commit secrets, `.env` files, or `node_modules/`.

---

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](./LICENSE).
