---
id: design/layout-and-hierarchy
kind: skill
version: 0.1.0
title: Layout & Visual Hierarchy
description: Design clear spatial structure, spacing rhythm, focal hierarchy, and responsive breakpoints.
triggers:
  - layout
  - grid
  - spacing
  - hierarchy
  - responsive
phases: [plan, implement, critique]
requires:
  - rule/context-first
references: []
optional_tools: []
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Layout & Visual Hierarchy

Structure pages so users immediately understand what matters most, what is secondary, and what action to take next.

## 1. Visual Hierarchy
- Establish clear contrast between **Primary** (1 main action/focal area), **Secondary** (supporting context/navigation), and **Tertiary** (metadata/footnotes).
- Use size, weight, spacing, and surface contrast—not borders around every single box—to group related items.

## 2. Spacing & Grid Rhythm
- Use a consistent spacing scale (e.g., `4px` / `8px` multiples or existing project tokens).
- Maintain generous breathing room around focal content and tighter grouping between tightly coupled elements (e.g., label + input).
- Avoid monotonous identical-width card grids when content has natural asymmetry (e.g., featured item + compact list).

## 3. Responsive Flow
- Design mobile (`320px–375px`), tablet (`768px`), and desktop (`1280px+`) intentionally—never just shrink desktop columns until they break.
- Ensure zero unintended horizontal overflow at any standard viewport.
- Keep primary navigation and primary actions reachable on small screens.
