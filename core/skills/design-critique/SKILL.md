---
id: quality/design-critique
kind: skill
version: 0.2.0
title: Design Critique & Anti-Slop Review
description: Conduct structured, severity-triaged design reviews across hierarchy, interface quality, accessibility, and originality without conflating code inference with runtime observation.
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

**Boundary:** Design Critique **identifies, triages, and prioritizes** interface problems. Hand off deep layout restructuring to `design/layout-and-hierarchy`, type/color decisions to `design/typography-and-color`, CSS/token refactoring to `engineering/design-tokens-and-css`, and WCAG remediation details to `quality/accessibility-audit`.

## 1. Four-Lens Review Process

### A. Visual Hierarchy
- Check primary, secondary, and tertiary emphasis (can a user identify the purpose and primary action within 3 seconds?).
- Evaluate typographic scale contrast, readable line length, spacing rhythm, alignment/grouping, and cognitive load / information density.

### B. Interface Quality
- **Navigation & Consistency:** Clear wayfinding, consistent interactive patterns, predictable component states.
- **Forms & Async States:** Explicit `loading`, `empty`, `success`, and `error` states; inline validation that preserves user input.
- **Responsive & Data Clarity:** Clean adaptation across `375px`, `768px`, and `1280px+` without clipping; readable tables/charts (`tabular-nums`, clear legends); immediate interaction feedback.

### C. Accessibility
- Verify contrast/readability, keyboard operability, `:focus-visible` indicators, semantic landmarks/headings, accessible form labels/errors, and `prefers-reduced-motion` when motion exists.

### D. Design Quality & Originality
- Audit against [Generic AI Anti-Patterns](../../references/generic-ai-antipatterns.md): flag generic copy, gratuitous gradients, decorative bloat, and repetitive 3-card grids.
- Verify imagery supports the actual product domain.
- Distinguish **intentional minimalism** from **incomplete design**; never recommend visual complexity merely to look sophisticated.

## 2. Severity System & Finding Format

- **Critical:** Blocks core functionality, accessibility, or usability (e.g., unreachable primary action, broken form submission, severe contrast/keyboard blocker).
- **Major:** Significantly weakens usability, comprehension, consistency, or responsive behavior (e.g., mobile overflow, missing error/empty states, competing visual hierarchy).
- **Minor:** Polish issue with low user impact (e.g., minor spacing inconsistency, subtle alignment drift).

Every finding must record:
1. **Finding & affected component**
2. **Severity** (`Critical` | `Major` | `Minor`)
3. **Evidence / observation**
4. **Why it matters**
5. **Recommended correction**
6. **How to verify**

## 3. Honest Report Structure

Group findings under three explicit evidence tiers (never claim visual or interaction verification without supporting evidence):
- **Confirmed via browser interaction** (live DOM/viewport/keyboard checks)
- **Visible in screenshots** (static visual inspection at named viewports)
- **Inferred from source-code inspection** (HTML/CSS/component review only)
