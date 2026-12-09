---
id: engineering/frontend-architecture
kind: skill
version: 0.1.0
title: Frontend & UI Architecture
description: Structure maintainable component boundaries, state/routing, responsive UI, and frontend performance.
triggers:
  - frontend architecture
  - component structure
  - state management
  - routing
  - performance
phases: [plan, implement, audit]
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

# Frontend & UI Architecture

Creation-adjacent engineering for resilient, maintainable interfaces.

## 1. Component & Rendering Boundaries
- Separate pure/presentational UI rendering from data-fetching, auth, and business-logic modules.
- **SSR / RSC Boundaries (when using Next.js / Server Components):** Keep data-fetching and secrets in Server Components; push `"use client"` down to the smallest interactive leaf (forms, filters, dialogs) rather than marking whole pages client-side.
- **State Placement:** Keep ephemeral UI state (dialog open, hover) local; keep shareable view state (filters, tabs, sort, pagination) in URL/query params or explicit state models; avoid premature global stores.

## 2. Async, Empty & Error States
Every data-driven view and async form must explicitly handle:
- **Loading:** Non-shifting skeleton/spinner and disabled submit button to prevent duplicate requests.
- **Empty (No Data vs. Filtered Empty):** Clear explanation plus a one-click **Reset filters** action when filters return zero matches.
- **Error:** Actionable inline message (`aria-live="polite"`) with a retry path that preserves user input.

## 3. Performance & Responsive Guardrails
- Reserve explicit aspect ratios/dimensions to prevent CLS; lazy-load heavy off-screen canvases/charts.
- Animate only `transform` and `opacity` (guarded by `prefers-reduced-motion`); avoid fixed pixel widths (`width: 900px`) that cause horizontal overflow on `375px` viewports.

## 4. Observable Verification Checklist
1. Typecheck/build (`tsc` / bundler) and unit/contract tests (`npm test`) pass with zero new unjustified dependencies.
2. Existing IDs, form `name` attributes, routes, and exported business functions remain intact during redesigns.
3. Loading, empty-filter, and error recovery states are covered by tests or verifiable handlers.
