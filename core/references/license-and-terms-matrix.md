# License, Terms, and Permission Matrix

Use this matrix during Resource Governance evaluation. Every action (`browse`, `reference`, `reuse`, `download`, `modify`, `redistribute`, `install`, `connect_account`) must be evaluated independently across **Legal/Licence**, **Website Access**, **User Approval**, and **Technical/Security** gates.

## 1. Verdict States
- **`ALLOWED`**: All applicable gates are satisfied with verified evidence.
- **`REQUIRES_REVIEW`**: Evidence is incomplete, `unknown`, or `unverified` (e.g., unclear license or terms). Do not proceed until clarified.
- **`APPROVAL_REQUIRED`**: Legal and access gates are satisfied, but the action is Level 3 (`install`, `connect_account`, paid/restricted access) and requires explicit scoped user approval.
- **`DENIED`**: Blocked by license/terms/security policy or explicitly rejected by the user (Level 4).

## 2. Common License & Terms Patterns

| License / Terms Type | `browse` / `reference` | `reuse` / `modify` in App | `redistribute` as Pack / Template | Attribution | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MIT / Apache-2.0 / ISC** | `ALLOWED` | `ALLOWED` (with copyright notice) | `ALLOWED` (with notice) | Preserve license/copyright notice | Verify transitive dependencies for copyleft or security issues. |
| **MIT + Commons Clause** (e.g., React Bits free tier) | `ALLOWED` | `ALLOWED` in apps/client sites | **`DENIED`** (no selling/sublicensing as component pack) | Preserve notice | Check exact repo license file before redistributing templates. |
| **Custom Free Commercial** (e.g., Haikei, unDraw) | `ALLOWED` | `ALLOWED` (per verified terms) | **`DENIED`** (no asset-pack resale, no competing generator, no AI training) | Often optional; verify current terms | Never bulk-scrape assets from the website. |
| **Freemium / Auth-Gated Gallery** (e.g., Mobbin) | `ALLOWED` (public pages only) | **`DENIED`** without explicit license | **`DENIED`** | N/A | Never bypass paywalls or login walls. |
| **Unknown / Unverified** | `ALLOWED` (public docs only) | **`REQUIRES_REVIEW`** | **`REQUIRES_REVIEW`** | `REQUIRES_REVIEW` | Never assume public visibility equals free reuse. |
