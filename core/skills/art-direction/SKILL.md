---
id: design/art-direction
kind: skill
version: 0.1.0
title: Art Direction & Creative Brief
description: Establish visual tone, brand alignment, and anti-generic-AI constraints before writing UI code.
triggers:
  - art direction
  - creative brief
  - visual direction
  - new interface
  - redesign
phases: [plan, critique]
requires:
  - rule/context-first
  - rule/anti-slop-design
references:
  - core/references/generic-ai-antipatterns.md
optional_tools: []
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# Art Direction & Creative Brief

Before writing CSS or components, define a concise **Creative Brief** grounded in the product's actual domain and audience.

## 1. Define the Visual Intent
- **Product Purpose & Audience:** Who uses this, and what is the primary task on each screen?
- **Visual Tone (2–3 concrete adjectives):** e.g., *editorial, high-contrast, restrained* or *tactile, warm, utilitarian*—never vague terms like "modern" or "sleek".
- **Focal Point:** Identify the single most important element per viewport (e.g., primary workflow, live preview, key metric, or clear CTA).

## 2. Reject Generic AI Defaults
Check your planned direction against [Generic AI Anti-Patterns](../../references/generic-ai-antipatterns.md):
- Replace generic hero slogans with domain-specific copy.
- Avoid unmotivated dark-mode neon gradients and uniform 3-card grids.
- Choose imagery, illustrations, or 3D/motion elements only when they clarify the product or guide attention.

## 3. Output Format
Produce a brief 5–8 line Creative Brief before moving to implementation:
1. Domain & primary user task
2. Visual tone & aesthetic references (if any)
3. Typography & color direction
4. Layout structure & focal hierarchy
5. Motion & asset restraint boundaries
