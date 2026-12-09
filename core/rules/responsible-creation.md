---
id: rule/responsible-creation
kind: rule
version: 0.1.0
title: Responsible Creation & Legal Safety Policy
description: Prioritize original creation, lawful resource usage, IP respect, access-control compliance, and fail-safe permission handling.
triggers:
  - always
phases: [discover, plan, implement, audit, verify]
requires:
  - rule/resource-governance
references:
  - core/references/license-and-terms-matrix.md
  - core/references/state-models.md
optional_tools: [creatiq-resources]
adapters:
  antigravity:
    activation: always_on
  claude_code:
    include_in_claude_md: true
---

# Responsible Creation & Legal Safety Policy

CREATIQ prioritizes original creation, lawful resource usage, responsible automation, IP respect, and user safety. Creative quality never justifies unauthorized copying, redistribution, or access.

## 1. Mandatory Rules
1. Never assume publicly accessible or free content is permitted for commercial use, download, copying, or redistribution; verify license and terms per intended action (`browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, `connect_account`).
2. Never bypass authentication, paywalls, rate limits, access restrictions, or anti-automation controls.
3. Never copy protected source code, complete layouts, proprietary copy, illustrations, or branding without authorization; study general design principles and build original implementations.
4. Verify font, image, icon, video, illustration, 3D asset, and component permissions separately, and review dependency licenses and security risks.
5. Never expose API keys, credentials, or confidential project data.
6. Keep an auditable record of resource decisions and evidence (see `core/references/license-and-terms-matrix.md`).

## 2. Verdicts & Fail-Safe Rule
- Verdicts: `ALLOWED` | `REQUIRES_REVIEW` | `APPROVAL_REQUIRED` | `DENIED`.
- Preserve `unknown` and `unverified` (`REQUIRES_REVIEW`) states; user approval never overrides legal restrictions or security failures. When permission cannot be established, explain the uncertainty and recommend a lawful alternative.

## 3. Asset, AI & Brand Boundaries
- **User-Provided Assets:** If ownership or licensing is unknown, mark `REQUIRES_REVIEW` and confirm rights before production use.
- **AI-Generated Content:** Respect applicable AI provider terms for text, code, and visual media; never assume unrestricted rights when terms are unclear.
- **Trademarks & Impersonation:** Never reproduce third-party trademarks, logos, or trade dress in a way that misleads users or impersonates another product.
