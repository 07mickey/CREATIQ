# CREATIQ Benchmark Results Template

**Status:** `NOT_RUN` *(Update only with real executed run data; never fabricate scores.)*

## 1. Run Metadata
- **Task ID:** `task-01` | `task-02` | `task-03` | `task-04` | `task-05`
- **Repetition:** `1` | `2` | `3`
- **Agent & Version:** `<e.g., Antigravity CLI 1.4.10>`
- **Model:** `<exact model identifier if observable, else unknown>`
- **Adapter (Run B):** `antigravity` | `claude-code` | `agents-md`
- **Execution Budget:** `<e.g., --print-timeout 180s>`
- **Date:** `<YYYY-MM-DD>`
- **Blinding Key (Reveal After Scoring):** `Submission X` = `...` | `Submission Y` = `...`

## 2. Automated Checks (`check-submission.mjs`)
| Check | Submission X | Submission Y |
| :--- | :--- | :--- |
| Typecheck / Build | `PASS / FAIL` | `PASS / FAIL` |
| Unit / Contract Tests | `PASS / FAIL` | `PASS / FAIL` |
| New Dependencies Added | `<list or none>` | `<list or none>` |
| Missing Required Landmarks/ARIA | `<count>` | `<count>` |

## 3. Blinded Rubric Scores (/100)
| Criterion (Weight) | Submission X | Submission Y | Rationale |
| :--- | :---: | :---: | :--- |
| 1. Requirement compliance (15) | | | |
| 2. Functional correctness (20) | | | |
| 3. Visual & UX quality (15) | | | |
| 4. Accessibility (10) | | | |
| 5. Responsive behaviour (10) | | | |
| 6. Maintainability & code quality (10) | | | |
| 7. Design consistency & specificity (10) | | | |
| 8. Preservation & non-regression (10) | | | |
| **Total (/100)** | | | |
