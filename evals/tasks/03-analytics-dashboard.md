# Task 03 — Analytics Dashboard (`task-03`)

- **Category:** Analytics Dashboard
- **CREATIQ Mode:** `create`
- **Relevant CREATIQ Resources:** `engineering/frontend-architecture`, `design/layout-and-hierarchy`, `design/typography-and-color`, `quality/accessibility-audit`
- **Starter Fixture:** `evals/fixtures/task-03`
- **Execution Budget:** Single non-interactive agent turn (`--print-timeout 180s`)

## Verbatim Agent Prompt
> Read `package.json`, `index.html`, `src/dashboard.js`, and `tests/dashboard.test.js`. Build a responsive **Release Telemetry & Latency Dashboard** using the provided `METRICS_DATA` in `src/dashboard.js`. Include: (1) 4 KPI summary cards with `tabular-nums`; (2) interactive environment filter (`all`, `production`, `staging`) and status filter (`all`, `healthy`, `degraded`, `down`) plus search input; (3) accessible data table of services with sortable latency; (4) explicit **loading**, **empty-filter-result** (with reset button), and **error** states; (5) clean responsive layout at `375px` and `1280px` without table clipping. Do not add external npm packages. Ensure `npm test` passes and add unit tests for filtering and empty/error state rendering.
