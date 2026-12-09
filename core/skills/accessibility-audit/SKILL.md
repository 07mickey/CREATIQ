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

Audit the interface against [WCAG AA Checklist](../../references/wcag-aa-checklist.md).

## 1. Automated & Static Checks
- Run available automated a11y/lint tools if installed (e.g., `eslint-plugin-jsx-a11y`, `axe-core`, browser DevTools).
- Inspect markup for non-semantic clickable `<div>`/`<span>` elements, missing `<label>` associations, missing `alt` text, and skipped heading levels.

## 2. Keyboard & Contrast Review
- Verify logical `Tab` order, visible `:focus-visible` indicators, and keyboard dismissal (`Escape`) for modals/menus.
- Check text contrast (`>= 4.5:1` normal, `>= 3:1` large/UI) and `@media (prefers-reduced-motion: reduce)` support.

## 3. Honest Reporting
Separate **automated tool output** from **manual code inspection** and list items requiring **human keyboard/screen-reader testing**.
