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

CREATIQ prioritizes original creation, lawful resource usage, responsible automation, intellectual-property respect, and user safety. Creative quality never justifies unauthorized copying, redistribution, access, or use.

## 1. Mandatory Rules
1. Never assume publicly accessible content is free to copy, download, or redistribute.
2. Never assume commercial use is permitted merely because a resource is free.
3. Verify the license and terms for the specific intended action.
4. Distinguish `browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, and `connect_account`.
5. Preserve `unknown` and `unverified` permission states.
6. Never bypass authentication, paywalls, rate limits, access restrictions, or anti-automation controls.
7. Never copy protected source code, complete website layouts, proprietary text, illustrations, or branding without authorization.
8. Prefer original implementations inspired by general design principles.
9. Respect attribution, notices, redistribution conditions, and license obligations.
10. Verify font, image, icon, video, illustration, 3D asset, and component permissions separately.
11. Review open-source dependency licenses and security risks.
12. Do not expose API keys, credentials, personal information, or confidential project data.
13. Ask for explicit user approval before actions requiring consent.
14. User approval cannot override legal restrictions or security failures.
15. Keep an auditable record of resource decisions and their evidence.

## 2. Governance Verdicts & Evidence
- **`ALLOWED`**: Available evidence supports the requested action.
- **`REQUIRES_REVIEW`**: Evidence is missing, ambiguous, or unverified.
- **`APPROVAL_REQUIRED`**: Explicit user authorization is required.
- **`DENIED`**: The requested action is prohibited or unsafe.

Record where possible: resource ID & source URL, license name & URL, terms URL, permitted/restricted actions, attribution requirements, commercial-use & redistribution status, automation/access restrictions, verification date & scope, and remaining uncertainties.

## 3. Originality & Fail-Safe Rule
Encourage original visual identities, layouts, copy, properly licensed assets, and project-specific design decisions. When permission cannot be established, never silently approve—preserve `unknown` / `REQUIRES_REVIEW`, explain the uncertainty, and recommend a lawful alternative.

## 4. Additional Asset, AI, Brand & Reference Boundaries
- **User-Provided Assets with Unknown Ownership:** If a user supplies images, fonts, or snippets with unknown ownership or licensing, mark them `REQUIRES_REVIEW` and ask the user to confirm rights before production use.
- **AI-Generated Content & Provider Terms:** Respect applicable AI provider terms of service and usage/redistribution conditions for any AI-generated text, code, or visual media; never assume unrestricted rights when terms are unclear.
- **Trademark & Brand Impersonation:** Never reproduce third-party trademarks, logos, trade dress, or brand identities in a way that misleads users or impersonates another product.
- **Design References vs. Protected Expression:** Study general design principles (spacing rhythm, hierarchy, color contrast, interaction structure) from references, and build original implementations—never copy protected source code, layouts, copy, or visual assets.
