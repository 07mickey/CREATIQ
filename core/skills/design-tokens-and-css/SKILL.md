---
id: engineering/design-tokens-and-css
kind: skill
version: 0.1.0
title: Design Tokens & CSS Architecture
description: Organize CSS custom properties, themes, and styling conventions without fighting the project stack.
triggers:
  - css
  - tailwind
  - design tokens
  - theme
  - styling
phases: [plan, implement]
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

# Design Tokens & CSS Architecture

## 1. Follow the Project's Existing System
- If the project uses Tailwind, CSS Modules, styled-components, or plain CSS variables, **work inside that system**—never introduce a competing CSS framework.
- Map new visual decisions to existing theme files (`tailwind.config.*`, `globals.css`, `tokens.css`) before creating new tokens.

## 2. Two-Tier Token Structure
1. **Primitive / Palette Tokens** (raw scale values, e.g., `--space-4`, `--radius-md`).
2. **Semantic Tokens** (intent-based aliases, e.g., `--surface-card`, `--text-primary`, `--accent-primary`).

Components should consume **semantic tokens** so dark/light themes or future redesigns stay localized and safe.
