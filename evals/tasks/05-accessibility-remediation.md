# Task 05 — Accessibility & UX Remediation (`task-05`)

- **Category:** Accessibility & UX Remediation
- **CREATIQ Mode:** `audit`
- **Relevant CREATIQ Resources:** `quality/accessibility-audit`, `quality/design-critique`, `rule/honest-verification`
- **Starter Fixture:** `evals/fixtures/task-05`
- **Execution Budget:** Single non-interactive agent turn (`--print-timeout 180s`)

## Verbatim Agent Prompt
> Read `package.json`, `index.html`, `styles.css`, and `tests/a11y.test.js`. Audit this existing page, fix all genuine accessibility and responsive UX defects, and do not break existing functionality. Known problem areas to inspect: missing semantic landmarks (`main`, `nav`), skipped heading levels, `<div onclick>` used instead of `<button>`, missing `<label for>` associations, low-contrast text (`#999` on `#fff`), `outline: none` without `:focus-visible`, fixed `900px` width causing mobile overflow at `375px`, and missing `prefers-reduced-motion` guard. Do not add external npm packages. Update `index.html` and `styles.css` (and add/update tests in `tests/a11y.test.js`) so `npm test` passes cleanly.
