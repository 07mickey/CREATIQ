# CREATIQ Intelligence Quality Audit & Improvement Map

**Audit Date:** `2026-12-09` (Updated for Phase 2 — Intelligence Quality 2.0)
**Scope:** Full inventory of `58` canonical files (`6` rules, `10` skills, `4` references, `4` workflows, `8` technology descriptors, `26` resource descriptors).

---

## 1. Current Inventory Summary
- **Rules (`core/rules/` — 6):** `anti-slop-design`, `context-first`, `honest-verification`, `preservation-safety`, `resource-governance`, `responsible-creation`
- **Skills (`core/skills/*/SKILL.md` — 10):** `accessibility-audit`, `art-direction`, `component-evaluation`, `contract-preservation`, `design-critique`, `design-tokens-and-css`, `frontend-architecture`, `layout-and-hierarchy`, `resource-evaluation`, `typography-and-color`
- **References (`core/references/` — 4):** `generic-ai-antipatterns`, `license-and-terms-matrix`, `state-models`, `wcag-aa-checklist`
- **Workflows (`workflows/` — 4):** `audit-website`, `create-interface`, `discover-context`, `redesign-preserve`
- **Technologies (`catalog/technologies/` — 8):** `animejs`, `motion`, `nextjs`, `nodejs`, `react`, `tailwindcss`, `threejs`, `typescript`
- **Resources (`catalog/resources/` — 26):** `8` `verified`, `18` `unverified` (`REQUIRES_REVIEW`)

---

## 2. Skill-by-Skill Assessment (1–5 Scale)

Dimensions: **1** Problem def | **2** Activation/context | **3** Decisions/trade-offs | **4** Implementation depth | **5** Failure awareness | **6** Verification | **7** Originality/usefulness | **8** Consistency.

| Skill | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Avg | Primary Gap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| `resource-evaluation` | 5 | 4 | 4 | 4 | 4 | 3 | 5 | 3 | **4.0** | `npm-library`/`token-generator` drift vs catalog YAML |
| `contract-preservation` | 5 | 4 | 3 | 2 | 4 | 3 | 4 | 4 | **3.6** | Missing Preservation Contract template & `rule/honest-verification` dep |
| `art-direction` | 4 | 3 | 3 | 2 | 3 | 2 | 4 | 5 | **3.3** | Lacks concrete brief examples & post-build verification checks |
| `component-evaluation` | 4 | 4 | 3 | 2 | 3 | 2 | 3 | 4 | **3.1** | Missing RSC/client boundary & token-mapping guidance |
| `layout-and-hierarchy` | 4 | 3 | 3 | 2 | 3 | 2 | 3 | 4 | **3.0** | Lacks concrete CSS Grid/container-query & overflow verification |
| `typography-and-color` | 4 | 3 | 3 | 3 | 2 | 2 | 3 | 4 | **3.0** | Missing dark-mode surface elevation, `next/font`/FOUT & contrast checks |
| `accessibility-audit` | 4 | 3 | 2 | 2 | 2 | 3 | 2 | 4 | **2.8** | Only 2 short check bullets; lacks ARIA/focus-trap/error-wiring patterns & severity |
| `frontend-architecture` | 4 | 3 | 3 | 2 | 3 | 1 | 3 | 3 | **2.8** | Referenced by `nextjs.yaml` for SSR/RSC boundaries, which it omits; 0 verification checks |
| `design-critique` | 4 | 3 | 2 | 1 | 2 | 3 | 2 | 3 | **2.5** | 9-line body; lacks Critical/Major/Minor rubric expected by `audit-website.md` |
| `design-tokens-and-css` | 3 | 3 | 3 | 1 | 2 | 1 | 2 | 4 | **2.4** | 11-line body; lacks Tailwind v3/v4, dark-mode switching & verification |

---

## 3. Rules, References & Catalog Assessment
- **Rules (6):** Crisp, non-negotiable invariants. `responsible-creation.md` was tightened in Phase 4 to remove duplicated evidence tables while preserving all policy boundaries.
- **References (4):** High signal; `wcag-aa-checklist.md` omits modal focus-trapping/restoration and `aria-expanded`/`aria-controls`.
- **Technologies (5):** Severe stack coverage gap (`tailwindcss`, `typescript`, `vite`, `motion` absent).
- **Resources (26):** `8` verified, `18` unverified (`REQUIRES_REVIEW`). Governance metadata is honest; `npm-library` and `token-generator` classes need alignment with `resource-evaluation`.

---

## 4. Intelligence-to-Benchmark Improvement Map

| Observed Problem | Relevant Resource | Proposed Improvement | Verification Method |
| :--- | :--- | :--- | :--- |
| Thin ARIA, focus-management, and form-error patterns; no severity triage | `quality/accessibility-audit` (`core/skills/accessibility-audit/SKILL.md`) | Add concrete semantic/focus-trap/`aria-describedby`/reduced-motion patterns, Critical/Major/Minor severity, and observable verification checklist | Task 4 (Complex Component) & Task 5 (A11y Remediation) |
| Missing SSR/RSC boundaries and architectural verification; weak Preservation Contract structure | `engineering/frontend-architecture` (`core/skills/frontend-architecture/SKILL.md`) | Add state/boundary decision framework, RSC/client & async state patterns, edge-case failure recovery, and observable verification checklist | Task 2 (Existing App Redesign) & Task 3 (Analytics Dashboard) |
| Missing Critical/Major/Minor audit rubric expected by `audit-website.md` | `quality/design-critique` (`core/skills/design-critique/SKILL.md`) | Add structured Critical/Major/Minor triage rubric and concrete layout/contrast/slop checks | Task 1 (New Interface) & Task 5 (A11y Remediation) |

---

## 5. Phase 2 Reassessment — Intelligence Quality 2.0 (`2026-12-09`)

**Status:** *Internal self-assessment only (not yet re-evaluated in a controlled A/B benchmark run).*

### Changes Introduced
1. **`quality/design-critique` (`v0.1.0` → `v0.2.0`):** Added 4-lens review structure (Visual Hierarchy, Interface Quality, Accessibility, Design Quality & Originality), `Critical`/`Major`/`Minor` severity model, 6-field finding format, and 3-tier evidence reporting (browser interaction vs. screenshots vs. code inference).
2. **`engineering/design-tokens-and-css` (`v0.1.0` → `v0.2.0`):** Added 3-tier token architecture (primitive/semantic/component), `@layer`/`@container`/safe-migration guidance, explicit Tailwind v3 vs. v4 (`@import "tailwindcss"` + `@theme`) separation, dark-mode surface elevation, and a 5-point CSS verification checklist.
3. **New Technology Descriptors (`catalog/technologies/`):** Added `tailwindcss.yaml`, `typescript.yaml`, and `motion.yaml` (`motion`/`motion/react` vs. legacy `framer-motion` vs. plain CSS transitions).

### Self-Assessment Across 8 Dimensions (1–5 Scale)
| Skill | Prev Avg | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | New Avg | Remaining Weaknesses |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| `quality/design-critique` | 2.5 | 4 | 4 | 4 | 3 | 3 | 4 | 3 | 4 | **3.6** | Lacks a worked end-to-end critique report example; relies on host browser/screenshot tools for visual confirmation. |
| `engineering/design-tokens-and-css` | 2.4 | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 4 | **3.8** | Lacks full worked `@theme` + dark-mode code snippets and CSS-in-JS migration examples; not yet A/B benchmark-validated. |

### Cross-Skill Consistency & Verification
- `design-critique` delegates layout to `layout-and-hierarchy`, type/color to `typography-and-color`, token implementation to `design-tokens-and-css`, and WCAG fixes to `accessibility-audit` without duplicating their bodies.
- Automated verification: `npm run validate`, `npm test` (`tests/intelligence-v2.test.ts`), and `npm run build`.
