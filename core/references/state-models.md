# CREATIQ State Data Models

CREATIQ separates **Installation State**, **Approval Records**, and **Resource Audit History** as three logically distinct data models. Even when persisted together in `.creatiq/installation-state.json` (or separate files), they must never be conflated.

---

## 1. Installation State (`installationState`)
Tracks only what CREATIQ installed into the target project and which files it owns.

- `schemaVersion`: string (e.g., `"0.1.0"`)
- `frameworkVersion`: string
- `targetAgent`: `"agents-md"` | `"antigravity"` | `"claude-code"`
- `installedAt`: ISO-8601 timestamp
- `installedSkills`: array of `{ id, version, source }`
- `managedFiles`: array of `{ path, ownership: "managed" | "merged-block", checksum, marker? }`

---

## 2. Approval Records (`approvalRecords`)
Tracks explicit user decisions for Level 3 actions. **Every record is strictly scoped** and never grants blanket permission for other actions, versions, or projects.

- `id`: unique approval ID
- `resourceId`: canonical resource ID (e.g., `"threejs"`)
- `action`: `"browse"` | `"reference"` | `"reuse"` | `"download"` | `"modify"` | `"redistribute"` | `"install"` | `"connect_account"`
- `version`: exact version or range (or `"unversioned"`)
- `targetProject`: canonical project path or identifier
- `environment`: `"local-dev"` | `"staging"` | `"production"` | `"ci"`
- `decision`: `"approved"` | `"rejected"` | `"revoked"`
- `decidedAt`: ISO-8601 timestamp
- `conditions`: array of strings (e.g., `["Include MIT license notice", "Dev dependency only"]`)

*Note:* User approval satisfies only the **User Approval** gate. It never overrides **Legal/Licence**, **Website Access**, or **Technical/Security** gates.

---

## 3. Resource Audit History (`resourceAuditHistory`)
Append-only chronological log of governance evaluations and outcomes for traceability.

- `timestamp`: ISO-8601 timestamp
- `resourceId`: string
- `action`: string
- `version`: string
- `gates`:
  - `legalPermission`: `"ALLOWED"` | `"REQUIRES_REVIEW"` | `"DENIED"`
  - `accessPermission`: `"ALLOWED"` | `"REQUIRES_REVIEW"` | `"DENIED"`
  - `userApproval`: `"ALLOWED"` | `"APPROVAL_REQUIRED"` | `"DENIED"` | `"NOT_REQUIRED"`
  - `technicalSecurity`: `"ALLOWED"` | `"REQUIRES_REVIEW"` | `"DENIED"`
- `finalVerdict`: `"ALLOWED"` | `"REQUIRES_REVIEW"` | `"APPROVAL_REQUIRED"` | `"DENIED"`
- `approvalId`: optional reference to `approvalRecords[].id`
- `reason`: concise human-readable explanation
