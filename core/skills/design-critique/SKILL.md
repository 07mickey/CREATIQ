---
id: quality/design-critique
kind: skill
version: 0.1.0
title: Design Critique & Anti-Slop Review
description: Evaluate an interface for hierarchy, visual clarity, responsive integrity, and originality.
triggers:
  - critique
  - design review
  - audit ui
  - visual review
phases: [audit, critique, verify]
requires:
  - rule/anti-slop-design
  - rule/honest-verification
references:
  - core/references/generic-ai-antipatterns.md
optional_tools: [browser]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Design Critique & Anti-Slop Review

Evaluate the interface honestly across five lenses:

1. **First-Glance Clarity:** Can a first-time user identify what this product does and what the primary action is within 3 seconds?
2. **Hierarchy & Rhythm:** Is there clear visual separation between primary, secondary, and tertiary elements, or does everything shout equally?
3. **Typography & Contrast:** Are line lengths, font weights, and text/surface contrast comfortable and consistent?
4. **Anti-Slop Check:** Check against [Generic AI Anti-Patterns](../../references/generic-ai-antipatterns.md). Flag generic copy, gratuitous gradients, and unmotivated animations.
5. **Responsive Integrity:** Check mobile (`375px`) and desktop (`1440px`) layouts. Clearly state whether findings are from **observed rendered output** or **code-level judgment**.
