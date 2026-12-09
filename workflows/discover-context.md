---
id: workflow/discover-context
kind: workflow
version: 0.1.0
title: Discover Project Context
description: Establish the Project Context Profile and portable 4-layer technology status before UI work.
triggers:
  - discover context
  - inspect project
phases: [discover]
requires:
  - rule/context-first
references: []
optional_tools: [creatiq-inspect]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Workflow: Discover Project Context

Run this workflow before any creation, audit, or redesign task.

## Steps
1. **Stack & Package Manager Layout:**
   - Check `package.json`, lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lockb`), `.yarnrc.yml` (Yarn PnP), or non-Node project files.
2. **4-Layer Technology Detection** (for relevant techs such as Node.js, React, Next.js, Anime.js, Three.js):
   - **Runtime:** Check if runtime/CLI is available on the machine (`available` / `unavailable` / `unknown`).
   - **Declared:** Check `package.json` (`dependencies` / `devDependencies`) and lockfile. *Note: A lockfile does not prove local installation.*
   - **Installed:** Check actual dependency layout (`node_modules`, pnpm store, Yarn PnP). If installation cannot be reliably established, report **`unknown`**, never `missing`.
   - **Source Usage:** Report `USAGE_DETECTED`, `NO_USAGE_DETECTED_IN_SCANNED_FILES` (listing scanned dirs), or `USAGE_UNKNOWN_OR_INCOMPLETE`.
3. **Styling & Design System Inventory:**
   - Locate CSS/Tailwind config, global stylesheets, CSS variables/tokens, fonts, and existing `components/` or `ui/` primitives.
4. **Functional & Test Baseline:**
   - Identify routes/pages, auth/API client boundaries, and existing test scripts (`test`, `build`, `lint`, `typecheck`).

## Exit Gate
Produce a concise **Project Context Profile** summarizing stack, tokens, reusable components, test commands, and any `unknown` detection states.
