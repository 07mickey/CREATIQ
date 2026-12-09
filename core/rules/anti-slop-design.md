---
id: rule/anti-slop-design
kind: rule
version: 0.1.0
title: Anti-Slop Design Rule
description: Prevent generic AI layouts, unmotivated animations, and unnecessary dependency bloat.
triggers:
  - create
  - redesign
  - ui
phases: [plan, implement, critique]
requires: []
references:
  - core/references/generic-ai-antipatterns.md
optional_tools: []
adapters:
  antigravity:
    activation: always_on
  claude_code:
    include_in_claude_md: true
---

# Anti-Slop Design Rule

Every visual, typographic, color, and motion choice must serve the product’s purpose and user task:

1. **No generic AI defaults:** Avoid unmotivated purple/blue neon gradients, gratuitous glassmorphism, identical 3-card bento grids, and placeholder hero copy.
2. **Purposeful motion only:** Never add decorative animations that delay interaction, cause layout shift, or ignore `prefers-reduced-motion`.
3. **Zero unnecessary bloat:** Do not install heavy UI or animation libraries when native HTML/CSS or existing project components solve the problem cleanly.
4. Consult [Generic AI Anti-Patterns](../references/generic-ai-antipatterns.md) during planning and critique.
