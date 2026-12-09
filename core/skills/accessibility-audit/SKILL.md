---
id: quality/accessibility-audit
kind: skill
version: 0.1.0
title: Accessibility (WCAG AA) Audit
description: Audit interfaces for semantic HTML, keyboard operability, contrast, and ARIA correctness.
triggers:
  - accessibility
  - a11y
  - wcag
  - contrast
  - keyboard
phases: [audit, verify]
requires:
  - rule/honest-verification
references:
  - core/references/wcag-aa-checklist.md
optional_tools: [browser, creatiq-verify]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Accessibility (WCAG AA) Audit

Audit and remediate interfaces against [WCAG AA Checklist](../../references/wcag-aa-checklist.md).

## 1. Severity Triage (Fix Critical First)
- **Critical (Blocker):** Keyboard traps, unreachable controls (`<div onclick>`), missing `<label for>` on inputs, missing dialog `role="dialog"` / `aria-modal="true"`, or unreadable text (`< 3:1` contrast).
- **Major (WCAG AA Fail):** Missing `:focus-visible` (or bare `outline: none`), skipped headings (`<h1>` -> `<h4>`), missing `aria-invalid` / `aria-describedby` error wiring, text contrast `< 4.5:1`, or missing `@media (prefers-reduced-motion: reduce)`.
- **Minor (Polish):** Redundant ARIA on native elements, missing `aria-label` on secondary `<nav>`.

## 2. Implementation Patterns
- **Forms & Validation:** Pair every `<input>`/`<select>`/`<textarea>` with `<label for="...">`. On invalid fields set `aria-invalid="true"` and `aria-describedby="<err-id>"`; announce async submit/status changes with `aria-live="polite"`.
- **Modals & Menus:** Use `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`. Trap `Tab`/`Shift+Tab` within focusable descendants while open, close on `Escape`, and restore focus to the trigger element on close.
- **Motion & Focus:** Never strip focus outlines globally without `:focus-visible`. Always guard CSS transitions/animations with `@media (prefers-reduced-motion: reduce)`.

## 3. Observable Verification Checklist
Verify before reporting completion:
1. Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`) and sequential headings (`h1` -> `h2` -> `h3`).
2. Zero `<div onclick>` or `<span onclick>` interactive controls.
3. Every form control has an explicit `<label for>` and error/status ARIA wiring.
4. `:focus-visible` and `@media (prefers-reduced-motion: reduce)` are present in CSS.
5. Automated tests (`npm test` / linter / `axe-core` if installed) pass; separate **automated checks** from **manual keyboard/screen-reader testing** still needed.
