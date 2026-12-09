---
id: engineering/design-tokens-and-css
kind: skill
version: 0.2.0
title: Design Tokens & CSS Architecture
description: Implement maintainable three-tier design tokens, CSS architecture, Tailwind v3/v4 integration, themes, and styling verification without fighting the project stack.
triggers:
  - css
  - tailwind
  - design tokens
  - theme
  - styling
phases: [plan, implement]
requires:
  - rule/context-first
references:
  - core/references/wcag-aa-checklist.md
optional_tools: []
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Design Tokens & CSS Architecture

**Boundary:** This skill governs **token and CSS implementation**. Pair with `design/typography-and-color` for scale/palette choices and `design/layout-and-hierarchy` for spatial composition. Always inspect existing styling files (`package.json`, `tailwind.config.*`, `globals.css`, `tokens.css`) before introducing new conventions.

## 1. Three-Tier Token Architecture

1. **Primitive tokens (raw values):** Scale and palette building blocks (`--color-slate-900`, `--space-4`, `--radius-md`).
2. **Semantic tokens (purpose-based):** Reference primitives by intent (`--bg-surface: var(--color-slate-50)`, `--text-primary`, `--border-subtle`, `--shadow-card`, `--duration-fast`).
3. **Component tokens (scoped overrides):** Define only where a component genuinely diverges (`--btn-bg: var(--accent-primary)`)—never duplicate the whole system per component.

Cover consistently: **colors & surface backgrounds**, **typography** (size, weight, line-height), **spacing**, **border radius**, **borders**, **shadows/elevation**, and **motion/transitions**.

## 2. CSS Architecture & Safe Migration
- **Cascade & Specificity:** Use CSS custom properties (`:root` / `[data-theme="dark"]`) and `@layer` (`reset, tokens, base, components, utilities`) to avoid `!important` wars.
- **Modern Layout:** Use Grid for 2D page structure, Flexbox for 1D alignment, and `@container` queries for reusable components that adapt to their slot rather than only viewport width.
- **Light & Dark Themes:** Keep primitive palettes fixed and swap **semantic** tokens (elevated surfaces lighten slightly in dark mode rather than relying on heavy drop shadows; preserve WCAG AA contrast and visible focus rings in both themes).
- **Safe Migration:** Wrap legacy styles in a lower layer or introduce semantic tokens incrementally on touched components—never rewrite working global CSS unnecessarily.

## 3. Tailwind CSS (v3 vs. v4 — Never Mix)
- **Tailwind v3:** JS config (`tailwind.config.{js,ts,mjs}`) with explicit `content: [...]`, `theme.extend`, `darkMode: "class"` (if toggled), and `@tailwind base; @tailwind components; @tailwind utilities;` in CSS.
- **Tailwind v4:** CSS-first via `@import "tailwindcss";`, `@theme { --color-brand: ...; }` (generating both utility classes and runtime CSS custom properties), automatic template detection, `oklch` default palette, and `@custom-variant dark (&:where(.dark, .dark *));` for class-based dark mode (instead of `darkMode: "class"`).
- **Discipline:** Use semantic theme tokens instead of repeated arbitrary values (`p-[13px]`, `text-[#3a3f4b]`); extract repeated multi-utility patterns into components or `@utility` / `@layer components` only when genuine reuse exists.

## 4. CSS Quality & Verification Checklist
Before completing styling changes, verify:
1. No uncontrolled specificity escalations (`!important`, deep nesting) or duplicate conflicting token definitions.
2. Minimal/justified arbitrary values; new styles reuse existing project tokens.
3. No horizontal overflow or clipped controls across `375px`, `768px`, and `1280px+`.
4. Theme switching (if supported) preserves surface elevation, WCAG AA contrast ([WCAG AA Checklist](../../references/wcag-aa-checklist.md)), and `:focus-visible` states.
5. Transitions/animations are guarded by `@media (prefers-reduced-motion: reduce)` when motion is present, and unrelated global styles remain untouched.
