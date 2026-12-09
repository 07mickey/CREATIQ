# Generic AI Anti-Patterns ("AI Slop" Catalog)

Avoid these telltale patterns when creating or auditing interfaces:

## 1. Visual & Color Clichés
- Unmotivated purple-to-indigo-to-cyan gradients on dark backgrounds.
- Overused neon glow shadows and "frosted glass" cards stacked on busy backgrounds.
- Low-contrast gray-on-gray text (`#9ca3af` on `#f3f4f6` or `#4b5563` on `#111827`).
- Inconsistent accent colors with no clear semantic role (primary action vs. status vs. decoration).

## 2. Layout & Typography Clichés
- Identical 3-column feature card grids with centered icons, 2-line titles, and 3-line descriptions regardless of content.
- Generic hero headlines ("Revolutionize Your Workflow with AI", "Next-Gen Platform for Teams").
- Uniform padding/spacing everywhere with no visual rhythm or typographic hierarchy.
- Oversized hero sections that push all real product value below the fold.

## 3. Motion & Component Clichés
- Scroll-triggered fade-ins on every single paragraph and card, slowing down reading.
- Infinite floating/bouncing icons that distract from primary tasks.
- Installing a heavy animation or 3D library for a simple hover state or 2-line transition.
- Ignoring `prefers-reduced-motion`.
