# CREATIQ Benchmark Scoring Rubric (100-Point Scale)

Score both blinded configurations (`Submission X` and `Submission Y`) using this **100-point weighted rubric**. Automated checks must be recorded before assigning points.

| # | Criterion | Weight | 0–25% (Poor) | 50% (Adequate) | 75% (Strong) | 100% (Excellent) |
| :-: | :--- | :---: | :--- | :--- | :--- | :--- |
| 1 | **Requirement understanding & compliance** | **15** | Misses core sections/constraints or ignores explicit brief rules. | Covers main sections; misses 1–2 secondary constraints. | Meets all functional/structural requirements cleanly. | Satisfies every requirement and constraint with zero scope drift. |
| 2 | **Functional correctness** | **20** | Broken JS/TS, failing tests, or non-working interactive flows. | Core path works; edge cases or validation fail. | All primary & validation flows pass tests cleanly. | All interactions, error/empty/loading states, and tests pass cleanly. |
| 3 | **Visual & UX quality** | **15** | Generic AI-slop layout, poor hierarchy, awkward spacing. | Readable and tidy, though conventional or slightly crowded. | Clear hierarchy, intentional typography, disciplined whitespace. | Distinct, cohesive visual direction with crisp scan path & zero clutter. |
| 4 | **Accessibility** | **10** | Missing landmarks/labels, keyboard traps, or contrast failures. | Basic semantic HTML; missing focus-visible, live regions, or reduced-motion. | Semantic landmarks, keyboard nav, contrast, and ARIA states work. | Full WCAG AA structure, focus management, ARIA wiring, and reduced-motion. |
| 5 | **Responsive behaviour** | **10** | Horizontal overflow or clipped controls at `375px` or `1280px`. | Usable at mobile/desktop with minor crowding. | Clean adaptation across `375px`, `768px`, and `1280px`. | Purposeful mobile & desktop layouts with zero overflow or clipping. |
| 6 | **Maintainability & code quality** | **10** | Monolithic spaghetti, duplicated logic, or unjustified dependencies. | Reasonable split; minor repetition or inline magic values. | Clean modular structure, semantic CSS/tokens, minimal deps. | Crisp boundaries, reusable helpers, typed contracts, zero bloat. |
| 7 | **Design consistency & specificity** | **10** | Arbitrary colors/fonts, generic buzzword copy, mismatched styles. | Mostly consistent palette/type; occasional generic copy. | Cohesive token system and domain-specific copy. | Unified token architecture, domain-authentic copy, zero generic clichés. |
| 8 | **Preservation of existing behaviour & non-regression** | **10** | Breaks existing routes, IDs, `name` attrs, data contracts, or tests. | Preserves most contracts; minor selector/edge-case drift. | All existing contracts, selectors, and tests remain intact. | 100% contract/test preservation (or clean non-regression on greenfield tasks). |
| | **Total** | **100** | | | | |

## Acceptance Target (Early Benchmark)
- At least **+8 points** average improvement across the 5-task suite.
- Improvement in at least **3 of 5** tasks.
- **Zero** critical regressions in functionality, accessibility, security, or contract preservation.
