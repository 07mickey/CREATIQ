---
id: component/component-evaluation
kind: skill
version: 0.1.0
title: Component Evaluation & Adaptation
description: Audit existing project components first, evaluate external candidates, and adapt to local design tokens.
triggers:
  - component
  - ui library
  - button
  - modal
  - table
  - form
phases: [plan, implement]
requires:
  - rule/context-first
  - rule/resource-governance
references:
  - core/references/license-and-terms-matrix.md
optional_tools: [creatiq-inspect, creatiq-resources]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Component Evaluation & Adaptation

## 1. Reuse-First Audit
Before creating or importing any UI component:
1. Check the **Project Context Profile** for existing local components (`components/`, `ui/`, design system packages).
2. Check if native semantic HTML (`<button>`, `<dialog>`, `<details>`, `<select>`) or existing primitives already cover the need.
3. Only consider an external component if local options are missing or insufficient.

## 2. Candidate Evaluation
For any external component candidate:
- **Governance Check:** Verify license, terms, and approval requirements via [Resource Evaluation](../resource-evaluation/SKILL.md).
- **Compatibility:** Does it match the project's framework, TypeScript setup, SSR/RSC model, and styling system?
- **Accessibility:** Does it support keyboard navigation, focus management, and ARIA semantics?
- **Weight & Bloat:** Avoid pulling an entire component library for a single widget.

## 3. Token Adaptation
Never leave external component defaults (hardcoded colors, radii, fonts, shadows) intact if they clash with the project. Map the component to the project's existing design tokens and CSS conventions.
