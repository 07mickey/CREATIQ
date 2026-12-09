---
id: workflow/create-interface
kind: workflow
version: 0.1.0
title: Create Interface
description: Build a new interface or website from scratch with art direction, component discipline, and honest verification.
triggers:
  - create interface
  - build website
  - new ui
phases: [discover, plan, implement, verify]
requires:
  - workflow/discover-context
  - rule/anti-slop-design
  - rule/resource-governance
  - rule/honest-verification
references: []
optional_tools: [creatiq-inspect, creatiq-resources, browser]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Workflow: Create Interface

## Phase 1 — Discover Context
- Execute [Discover Project Context](./discover-context.md).

## Phase 2 — Art Direction & Component Plan
- Load [Art Direction](../core/skills/art-direction/SKILL.md), [Layout & Hierarchy](../core/skills/layout-and-hierarchy/SKILL.md), and [Typography & Color](../core/skills/typography-and-color/SKILL.md).
- Load [Component Evaluation](../core/skills/component-evaluation/SKILL.md) to reuse existing project primitives first.
- If external resources are needed, evaluate them under [Resource Evaluation](../core/skills/resource-evaluation/SKILL.md) and request Level 3 approval before any installation or account connection.
- **Gate:** Present a concise Creative & Architecture Plan before writing UI code.

## Phase 3 — Implement
- Load [Frontend Architecture](../core/skills/frontend-architecture/SKILL.md) and [Design Tokens & CSS](../core/skills/design-tokens-and-css/SKILL.md).
- Implement responsive layouts, semantic HTML, and token-mapped styles.

## Phase 4 — Critique & Honest Verification
- Load [Design Critique](../core/skills/design-critique/SKILL.md) and [Accessibility Audit](../core/skills/accessibility-audit/SKILL.md).
- Run available build/lint/test commands and optional browser checks (desktop + mobile).
- Report results separated into **Automated Measurements**, **Agent Judgments**, and **Human-Reviewed Decisions**.
