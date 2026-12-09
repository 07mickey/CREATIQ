---
id: workflow/redesign-preserve
kind: workflow
version: 0.1.0
title: Redesign and Preserve
description: Redesign an existing website's UI/UX while protecting routes, auth, APIs, and business logic.
triggers:
  - redesign
  - refresh ui
  - modernize website
phases: [discover, plan, implement, verify]
requires:
  - workflow/discover-context
  - rule/preservation-safety
  - rule/anti-slop-design
  - rule/honest-verification
references: []
optional_tools: [creatiq-inspect, creatiq-resources, browser]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Workflow: Redesign and Preserve

## Phase 1 — Discover & Build Preservation Contract
- Execute [Discover Project Context](./discover-context.md).
- Load [Contract Preservation](../core/skills/contract-preservation/SKILL.md).
- Run existing tests now to establish a baseline (record exact pass/fail or "no tests found").
- **Gate:** Document the **Preservation Contract** (routes, auth guards, form names/handlers, API calls, state invariants, and untested flows).

## Phase 2 — Audit & Redesign Plan
- Load [Design Critique](../core/skills/design-critique/SKILL.md) and [Art Direction](../core/skills/art-direction/SKILL.md).
- Present the Redesign Plan showing visual/component improvements alongside how every Preservation Contract item stays intact.

## Phase 3 — Incremental Implementation
- Load [Design Tokens & CSS](../core/skills/design-tokens-and-css/SKILL.md), [Layout & Hierarchy](../core/skills/layout-and-hierarchy/SKILL.md), and [Component Evaluation](../core/skills/component-evaluation/SKILL.md).
- Refactor presentation and tokens around existing logic hooks without altering API/auth contracts.

## Phase 4 — Parity & Quality Verification
- Re-run existing tests, typecheck, and build after the final edit.
- Run [Accessibility Audit](../core/skills/accessibility-audit/SKILL.md) and [Design Critique](../core/skills/design-critique/SKILL.md).
- Walk through the Preservation Contract and explicitly flag any untested flows for human verification.
