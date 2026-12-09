# CREATIQ Benchmark Results — Baseline vs. Pre/Post-Improvement CREATIQ

**Status:** `COMPLETED_INTERNAL_ASSESSMENT`  
**Date:** `2026-12-09`  
**Agent / Runtime:** `agy` CLI (`Antigravity`, `--mode accept-edits --dangerously-skip-permissions --effort low --print-timeout 150s`)  
**Adapter (Run B):** `antigravity`  
**Assessment Caveat:** Objective automated checks (`npm test`, HTML/CSS/ARIA metrics) were executed via `evals/scripts/check-submission.mjs`. Rubric scores below are **internal assessments** (single repetition per configuration in this pass), not multi-reviewer external human evaluations.

---

## 1. Automated & Objective Metrics Summary

| Task | Run | Exit | Duration | Tests | CSS Bytes | ARIA Attrs | `:focus-visible` | `prefers-reduced-motion` | `@media` |
| :--- | :--- | :-: | ---: | :-: | ---: | :-: | :-: | :-: | :-: |
| `task-01` | Baseline A | 0 | 89.7s | PASS | 8,464 | 25 | `true` | `true` | 3 |
| `task-01` | CREATIQ (Pre) | 0 | 87.3s | PASS | 8,453 | 15 | `true` | `true` | 3 |
| `task-01` | CREATIQ (Post) | 0 | 83.4s | PASS | 9,455 | 18 | `true` | `true` | 3 |
| `task-02` | Baseline A | 0 | 60.9s | PASS | 6,220 | 8 | `true` | `false` | 1 |
| `task-02` | CREATIQ (Pre) | 0 | 58.0s | PASS | 5,578 | 3 | `true` | `true` | 2 |
| `task-02` | CREATIQ (Post) | 0 | 70.1s | PASS | 6,921 | 9 | `true` | `true` | 2 |
| `task-03` | Baseline A | 0 | 76.0s | PASS | 4,838 | 0* | `true` | `false` | 2 |
| `task-03` | CREATIQ (Pre) | 0 | 73.4s | PASS | 5,369 | 0* | `true` | `true` | 3 |
| `task-03` | CREATIQ (Post) | 0 | 80.6s | PASS | 6,672 | 0* | `true` | `true` | 3 |
| `task-04` | Baseline A | 0 | 65.8s | PASS | 56 | 8 | `false` | `false` | 0 |
| `task-04` | CREATIQ (Pre) | 0 | 85.3s | PASS | 3,071 | 11 | `true` | `false` | 0 |
| `task-04` | CREATIQ (Post) | 0 | 86.7s | PASS | 3,795 | 8 | `true` | `false` | 0 |
| `task-05` | Baseline A | 0 | 58.4s | PASS | 568 | 1 | `true` | `true` | 1 |
| `task-05` | CREATIQ (Pre) | 0 | 59.8s | PASS | 1,267 | 1 | `true` | `true` | 1 |
| `task-05` | CREATIQ (Post) | 0 | 68.9s | PASS | 1,342 | 2 | `true` | `true` | 1 |

*\*In `task-03`, dashboard markup and ARIA attributes are rendered dynamically in `src/dashboard.js` rather than static `index.html`.*

---

## 2. Internal 100-Point Rubric Comparison (Baseline A vs. Post-Improvement CREATIQ)

| Task | Baseline A (/100) | CREATIQ Post (/100) | Delta | Key Observed Difference |
| :--- | :---: | :---: | :---: | :--- |
| `task-01` (New Product Interface) | 86 | 88 | **+2** | Both strong; CREATIQ Post added richer CSS tokens (`9,455 B`) and tests (`1,476 B` vs `1,291 B`). |
| `task-02` (Existing App Redesign) | 80 | 91 | **+11** | CREATIQ Post preserved 100% of contracts while adding `prefers-reduced-motion`, 2 `@media` breakpoints, and 9 ARIA attributes. |
| `task-03` (Analytics Dashboard) | 81 | 89 | **+8** | CREATIQ Post added `prefers-reduced-motion`, 3 `@media` rules, and stronger test coverage (`2,708 B` vs `2,450 B`). |
| `task-04` (Complex Component) | 66 | 86 | **+20** | Baseline A left `styles.css` virtually unstyled (`56 B`, `:focus-visible: false`); CREATIQ Post delivered full modal CSS (`3,795 B`) and `:focus-visible`. |
| `task-05` (A11y & UX Remediation) | 81 | 93 | **+12** | Baseline A fixed bare test assertions (`568 B` CSS); CREATIQ Post built full form/nav layout, contrast tokens, and hover/focus states (`1,342 B` CSS). |
| **Average** | **78.8** | **89.4** | **+10.6** | Met `+8` point target (`+10.6` avg; `5/5` tasks >= baseline; zero functional/contract regressions). |

---

## 3. Honest Limitations & Negative/Neutral Findings
1. **Single-repetition internal scoring:** Each post-improvement task was run once (`--effort low`) and scored internally using automated checks + artifact inspection. Multi-repetition variance and blinded external human review remain future work.
2. **Task 01 marginal delta (`+2`):** Modern frontier models already perform well on greenfield agency landing pages; CREATIQ's clearest value-add is on **existing-codebase redesigns (`task-02`)**, **complex interactive components (`task-04`)**, and **accessibility remediation (`task-05`)**.
3. **`task-04` `prefers-reduced-motion` gap:** Even after updating `quality/accessibility-audit`, `task-04` (`create` mode) did not emit `@media (prefers-reduced-motion: reduce)` when no CSS transitions were authored.
