---
id: workflow/audit-website
kind: workflow
version: 0.1.0
title: Audit Website
description: Perform a read-only design, component, frontend, and accessibility audit of an existing website.
triggers:
  - audit website
  - review ui
  - ux audit
phases: [discover, audit, report]
requires:
  - workflow/discover-context
  - rule/honest-verification
references: []
optional_tools: [creatiq-inspect, browser]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Workflow: Audit Website

This workflow is **read-only**—do not modify project files.

## Phase 1 — Discover Context
- Execute [Discover Project Context](./discover-context.md) and inspect the target routes/pages (plus live URL if browser tools are available).

## Phase 2 — Multi-Lens Audit
1. **Visual & Anti-Slop:** Apply [Design Critique](../core/skills/design-critique/SKILL.md).
2. **Layout & Typography/Color:** Check [Layout & Hierarchy](../core/skills/layout-and-hierarchy/SKILL.md) and [Typography & Color](../core/skills/typography-and-color/SKILL.md).
3. **Accessibility:** Apply [Accessibility Audit](../core/skills/accessibility-audit/SKILL.md).
4. **Frontend & Components:** Apply [Frontend Architecture](../core/skills/frontend-architecture/SKILL.md) and [Component Evaluation](../core/skills/component-evaluation/SKILL.md).

## Phase 3 — Prioritized Report
Deliver a structured report grouped by severity (Critical / Major / Minor) and strictly separated into:
- **Automated Measurements** (e.g., build/lint/a11y tool output, or state "none executed")
- **Agent Judgments** (code-level and structural findings)
- **Human Review Items** (subjective visual/UX and untested interactive flows)
