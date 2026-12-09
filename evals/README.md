# CREATIQ Benchmark Lab

This directory contains CREATIQ's controlled, reproducible **A/B Benchmark Lab** comparing an existing coding agent working **without CREATIQ** (Configuration A — Baseline) against the **same** agent working **with CREATIQ** installed via its native adapter (Configuration B — CREATIQ).

---

## 1. Experimental Controls & Contamination Prevention

1. **Immutable Starter Snapshots (`evals/fixtures/`):** Each task starts from a frozen, buildable TypeScript + HTML/CSS + `node:test` project.
2. **External Isolated Workspaces (`evals/scripts/prepare-run.mjs`):**
   - Copies the task fixture into `/tmp/creatiq-evals/<run-id>/{run-a,run-b}` **outside** the CREATIQ repository.
   - Verifies that `run-a/` and its ancestor directories contain **zero** CREATIQ or agent instruction files (`.creatiq/`, `.agents/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`).
   - Installs CREATIQ into `run-b/` using `creatiq install run-b --target <adapter> --task <create|redesign|audit> --apply`.
3. **Sequential Execution:** Run A and Run B are executed in fresh, independent agent sessions with identical prompts, model, mode, and timeout budgets.
4. **Automated Objective Checks (`evals/scripts/check-submission.mjs`):** Runs `npm test` (`node --test`), `tsc --noEmit` (where configured), `package.json` dependency diffs, and structural HTML/CSS/ARIA checks.
5. **Blinded Artifact Packaging (`evals/scripts/blind-submissions.mjs`):** Strips `.creatiq/`, `.agents/`, `.claude/`, `AGENTS.md`, and `CLAUDE.md` from copies of `run-a` and `run-b`, randomizes them to `Submission X` and `Submission Y`, and writes a separate sealed key.

---

## 2. Five-Task Benchmark Suite

| Task | Category | Focus | CREATIQ Task Mode |
| :--- | :--- | :--- | :--- |
| [01-new-product-interface.md](./tasks/01-new-product-interface.md) | New Product Interface | Art direction, hierarchy, inquiry form, responsive layout | `create` |
| [02-existing-app-redesign.md](./tasks/02-existing-app-redesign.md) | Existing App Redesign | Visual upgrade while preserving routes, IDs, `name` attrs & tests | `redesign` |
| [03-analytics-dashboard.md](./tasks/03-analytics-dashboard.md) | Analytics Dashboard | KPI/table hierarchy, filters, empty/loading/error states | `create` |
| [04-complex-component.md](./tasks/04-complex-component.md) | Complex Component Design | Accessible multi-state modal/combobox, keyboard & validation | `create` |
| [05-accessibility-remediation.md](./tasks/05-accessibility-remediation.md) | Accessibility & UX Remediation | Fix seeded WCAG AA contrast, focus, label, and overflow bugs | `audit` |

---

## 3. Running a Benchmark Pair

```bash
# 1. Provision isolated Baseline (run-a) and CREATIQ (run-b) workspaces
node evals/scripts/prepare-run.mjs --task task-01 --adapter antigravity

# 2. Run Configuration A and Configuration B in separate fresh agent sessions
#    using the exact prompt in evals/tasks/01-*.md

# 3. Run objective automated checks on both workspaces
node evals/scripts/check-submission.mjs /tmp/creatiq-evals/<run-id>/run-a
node evals/scripts/check-submission.mjs /tmp/creatiq-evals/<run-id>/run-b

# 4. Create blinded Submission X / Submission Y bundles for scoring
node evals/scripts/blind-submissions.mjs /tmp/creatiq-evals/<run-id>
```

---

## 4. Known Limitations

- Antigravity CLI (`agy`) runs in a local user environment; user-level global config outside the workspace (`~/.gemini/`, `~/.agents/`) must be kept free of CREATIQ rules for Baseline A to remain uncontaminated.
- Single-evaluator or internal blinded scoring is less strong than multi-reviewer human evaluation and is always labeled explicitly when used.
- Fixtures use self-contained Node `node:test` + DOM/HTML/CSS verification so benchmarks run deterministically offline without `npm install` network variance.
