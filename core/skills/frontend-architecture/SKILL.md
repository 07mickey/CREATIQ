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

Creation-adjacent engineering for resilient, maintainable interfaces:

## 1. Component Boundaries
- Keep presentational UI components cleanly separated from data-fetching, auth, and business-logic hooks.
- Avoid deeply nested prop drilling or premature global state for purely local UI state (e.g., modal open/close, tab selection).

## 2. State, Routing & Errors
- Preserve URL/route structure and deep-linkable state (filters, pagination, tabs) rather than hiding navigation state in ephemeral variables.
- Handle loading, empty, and error states intentionally for every async boundary.

## 3. Frontend Performance
- Avoid layout shifts (reserve explicit aspect ratios/dimensions for images and embeds).
- Lazy-load heavy non-critical modules (e.g., 3D canvases, complex charts, off-screen modals) instead of bloating initial page bundles.
- Use CSS transforms/opacity for transitions rather than triggering layout recalculations (`width`, `top`, `left`).
