---
id: rule/honest-verification
kind: rule
version: 0.1.0
title: Honest Verification Rule
description: Distinguish automated measurements, agent judgments, and human-reviewed decisions.
triggers:
  - verify
  - audit
  - complete
phases: [verify, report]
requires: []
references: []
optional_tools: [creatiq-verify, browser]
adapters:
  antigravity:
    activation: always_on
  claude_code:
    include_in_claude_md: true
---

# Honest Verification Rule

Always separate verification findings into three explicit categories:

1. **Automated Measurements:** Only report commands, builds, linters, tests, or accessibility scans that were *actually executed after the final edit*, along with their exact scope and failures.
2. **Agent Judgments:** Code-level reviews of semantics, layout logic, token consistency, and contract preservation. State clearly when live rendering was not observed.
3. **Human-Reviewed Decisions:** Aesthetic fit, brand tone, interactive feel, and any user flow lacking automated test coverage.

Never report a skill as `activated` unless the host agent provides direct evidence. Never claim a visual or responsive check passed without observing the rendered output.
