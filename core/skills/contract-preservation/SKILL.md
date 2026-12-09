---
id: engineering/contract-preservation
kind: skill
version: 0.1.0
title: Contract & Business-Logic Preservation
description: Protect existing APIs, authentication guards, forms, and business logic during redesigns.
triggers:
  - preserve
  - redesign
  - api contract
  - auth
  - business logic
phases: [discover, plan, implement, verify]
requires:
  - rule/context-first
  - rule/preservation-safety
references: []
optional_tools: []
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Contract & Business-Logic Preservation

When modifying or redesigning an existing application:

## 1. Build the Preservation Contract First
Before editing UI files, document:
- **Routes & Params:** All existing URLs, query params, and redirects.
- **Auth & Permissions:** Route guards, session checks, role conditionals, and sign-in/out flows.
- **API & Data Contracts:** Request payloads, response shapes, form `name` attributes, validation rules, and error handling.
- **Existing Tests:** Which unit/integration/E2E tests currently cover these flows (and which flows have *no* automated coverage).

## 2. Safe Refactoring Practices
- Refactor layout/markup/CSS around existing event handlers and state hooks rather than rewriting business logic from scratch.
- Keep form field names, `id`/`for` associations, and test selectors intact unless a change is explicitly requested.
- Re-run existing tests after edits and explicitly flag any untested flows for human verification.
