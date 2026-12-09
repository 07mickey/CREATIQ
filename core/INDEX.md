# CREATIQ Canonical Core Index

**CREATIQ** is an open-source, agent-independent Design and Creation Intelligence Framework.
All files in `core/`, `workflows/`, and `catalog/` are pure Markdown and YAML—usable directly by any human or AI coding agent with zero runtime dependencies.

---

## 1. Persistent Rules (`core/rules/`)

Rules are always-on guardrails that apply across every task:

| Rule | Purpose | File |
| :--- | :--- | :--- |
| **Context-First** | Run Project-Context Discovery before designing or editing UI | [context-first.md](./rules/context-first.md) |
| **Preservation Safety** | Protect existing routes, auth, APIs, and business logic during redesigns | [preservation-safety.md](./rules/preservation-safety.md) |
| **Anti-Slop Design** | Reject generic AI layouts, unmotivated animations, and dependency bloat | [anti-slop-design.md](./rules/anti-slop-design.md) |
| **Honest Verification** | Separate automated measurements, agent judgments, and human review | [honest-verification.md](./rules/honest-verification.md) |
| **Resource Governance** | Enforce Balanced Permissions, independent legal/access/security checks, and prompt-injection safety | [resource-governance.md](./rules/resource-governance.md) |
| **Responsible Creation** | Enforce original creation, IP respect, access-control compliance, and fail-safe verdicts | [responsible-creation.md](./rules/responsible-creation.md) |

---

## 2. Specialist Skills (`core/skills/`)

Load skills on demand based on the active workflow phase:

| Domain | Skill | Purpose | File |
| :--- | :--- | :--- | :--- |
| **Design** | Art Direction | Creative brief, visual tone, and brand fit | [art-direction/SKILL.md](./skills/art-direction/SKILL.md) |
| **Design** | Layout & Hierarchy | Grid composition, spacing rhythm, responsive flow | [layout-and-hierarchy/SKILL.md](./skills/layout-and-hierarchy/SKILL.md) |
| **Design** | Typography & Color | Type scales, contrast, semantic color roles | [typography-and-color/SKILL.md](./skills/typography-and-color/SKILL.md) |
| **Component** | Component Evaluation | Reuse-first audit, dependency/a11y fit, token adaptation | [component-evaluation/SKILL.md](./skills/component-evaluation/SKILL.md) |
| **Resource** | Resource Evaluation | Balanced permissions, license/terms/security checks | [resource-evaluation/SKILL.md](./skills/resource-evaluation/SKILL.md) |
| **Engineering** | Frontend Architecture | Component boundaries, state/routing, performance | [frontend-architecture/SKILL.md](./skills/frontend-architecture/SKILL.md) |
| **Engineering** | Design Tokens & CSS | Token architecture, theming, maintainable CSS | [design-tokens-and-css/SKILL.md](./skills/design-tokens-and-css/SKILL.md) |
| **Engineering** | Contract Preservation | API, auth, and business-logic protection | [contract-preservation/SKILL.md](./skills/contract-preservation/SKILL.md) |
| **Quality** | Design Critique | Visual review and anti-generic-AI audit | [design-critique/SKILL.md](./skills/design-critique/SKILL.md) |
| **Quality** | Accessibility Audit | WCAG AA semantics, keyboard, contrast, ARIA | [accessibility-audit/SKILL.md](./skills/accessibility-audit/SKILL.md) |

---

## 3. Workflows (`workflows/`)

- [Discover Project Context](../workflows/discover-context.md)
- [Create Interface](../workflows/create-interface.md)
- [Audit Website](../workflows/audit-website.md)
- [Redesign and Preserve](../workflows/redesign-preserve.md)

---

## 4. Shared References (`core/references/`)

- [WCAG AA Checklist](./references/wcag-aa-checklist.md)
- [License and Terms Matrix](./references/license-and-terms-matrix.md)
- [Generic AI Anti-Patterns](./references/generic-ai-antipatterns.md)
- [State Data Models](./references/state-models.md)
