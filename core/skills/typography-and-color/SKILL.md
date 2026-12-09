---
id: design/typography-and-color
kind: skill
version: 0.1.0
title: Typography & Color Systems
description: Establish readable type scales, semantic color roles, and accessible contrast.
triggers:
  - typography
  - fonts
  - color palette
  - theme
  - contrast
phases: [plan, implement, critique]
requires:
  - rule/context-first
references:
  - core/references/wcag-aa-checklist.md
optional_tools: []
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Typography & Color Systems

## 1. Typography
- Reuse existing project font families and type scales first; only introduce new fonts if the project lacks a usable system and licensing/performance are verified.
- Pair a clear display/heading voice with a highly legible body font (or use one well-proportioned sans/serif with distinct weights).
- Set comfortable reading line length (`55–75ch` for prose) and appropriate line-height (`1.4–1.6` for body text, `1.1–1.25` for large headings).

## 2. Semantic Color Roles
Define colors by **role**, not raw hex values scattered in components:
- `background` / `surface` / `surface-elevated`
- `text-primary` / `text-secondary` / `text-muted`
- `border-subtle` / `border-strong`
- `accent-primary` (primary actions) + `accent-contrast`
- Semantic states: `success`, `warning`, `danger`, `info`

## 3. Contrast & Accessibility
Verify planned foreground/background pairs against [WCAG AA Checklist](../../references/wcag-aa-checklist.md): `4.5:1` for normal text, `3:1` for large text and interactive UI borders/focus rings.
