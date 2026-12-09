---
id: resource/resource-evaluation
kind: skill
version: 0.1.0
title: External Resource Evaluation & Governance
description: Discover, classify, and evaluate external design/dev resources under the Balanced Permission Model.
triggers:
  - external resource
  - inspiration
  - icon
  - illustration
  - animation library
  - 3d
  - map
phases: [discover, plan, implement]
requires:
  - rule/resource-governance
references:
  - core/references/license-and-terms-matrix.md
  - core/references/state-models.md
optional_tools: [creatiq-resources]
adapters:
  antigravity:
    activation: model_decision
  claude_code:
    user_invocable: true
---

# External Resource Evaluation & Governance

Use this skill whenever considering an external library, component registry, inspiration gallery, visual asset, or 3D/mapping tool.

## 1. Classify by Actual Capability
Do not treat every website as a code library:
- `visual-reference-only` (e.g., inspiration galleries) -> Level 1 study only; no code/asset copying.
- `static-asset-generator` / `asset-pack` -> Check license, attribution, and bulk-scraping bans.
- `copy-paste-snippet` / `cli-registry` -> Check license, peer deps, and Level 3 CLI/package approval.
- `npm-package` / `npm-engine` / `hosted-sdk` -> Requires Level 3 explicit user approval before installation or account connection.

## 2. Evaluate Four Independent Gates
Evaluate the specific action (`browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, `connect_account`):
1. **Legal / Licence:** Verified license allows the specific action? If `unknown` or `unverified` -> return `REQUIRES_REVIEW`.
2. **Website Access:** Publicly accessible without bypassing auth, paywalls, or terms?
3. **User Approval:** Scoped to `(resource, action, version, targetProject, environment)` for Level 3 actions. User approval never overrides legal or access restrictions.
4. **Technical / Security:** Compatible with project stack, acceptable bundle/dependency impact, safe install scripts.

## 3. Level 3 Approval Request Format
When requesting approval to install or connect:
1. What is being installed/connected (exact package/CLI/service & version)
2. Why it is necessary
3. Which project/environment is affected
4. Required dependencies or permissions
5. Security, cost, and maintenance implications
6. Simpler zero-dependency or local alternatives

If the user rejects, respect the decision immediately and propose an alternative.
