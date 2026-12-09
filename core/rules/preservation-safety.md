---
id: rule/preservation-safety
kind: rule
version: 0.1.0
title: Preservation Safety Rule
description: Prevent silent breakage of routes, auth, API contracts, and business logic during redesigns.
triggers:
  - redesign
  - refactor
phases: [discover, plan, implement, verify]
requires:
  - rule/context-first
references: []
optional_tools: []
adapters:
  antigravity:
    activation: always_on
  claude_code:
    include_in_claude_md: true
---

# Preservation Safety Rule

When auditing or redesigning an existing application:

1. **Never silently alter or remove** existing routes, authentication guards, form field names/validation, API request/response contracts, or business logic.
2. Establish a **Preservation Contract** before editing UI code (documenting critical routes, interactive controls, data flows, and existing test coverage).
3. Separate visual/layout/token changes from functional logic changes whenever possible.
4. Never claim that functionality is preserved automatically unless automated tests covering those exact flows were executed and passed after your final edit. Flag untested flows explicitly for human verification.
