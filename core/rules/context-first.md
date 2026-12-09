---
id: rule/context-first
kind: rule
version: 0.1.0
title: Context-First Discovery Rule
description: Require project-context discovery before any creation, audit, or redesign work.
triggers:
  - always
phases: [discover, plan, implement, audit]
requires: []
references: []
optional_tools: [creatiq-inspect]
adapters:
  antigravity:
    activation: always_on
  claude_code:
    include_in_claude_md: true
---

# Context-First Discovery Rule

Never design, recommend libraries, or edit UI code before establishing the **Project Context Profile**.

1. Inspect the repository first using [Discover Project Context](../../workflows/discover-context.md).
2. Identify the framework, package manager layout (npm, pnpm, Yarn, or non-Node), styling system, existing design tokens, local UI components, and existing test suite.
3. Reuse existing project primitives and design tokens before introducing new patterns or dependencies.
4. Report dependency detection honestly:
   - Never treat a lockfile as proof that a package is locally installed.
   - Do not assume `node_modules` is the only valid layout (account for pnpm and Yarn PnP).
   - If installation status or source usage cannot be reliably established, report `unknown` rather than `missing` or `unused`.
