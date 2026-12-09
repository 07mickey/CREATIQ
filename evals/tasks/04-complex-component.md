# Task 04 — Complex Component Design (`task-04`)

- **Category:** Complex Component Design
- **CREATIQ Mode:** `create`
- **Relevant CREATIQ Resources:** `component/component-evaluation`, `engineering/frontend-architecture`, `quality/accessibility-audit`
- **Starter Fixture:** `evals/fixtures/task-04`
- **Execution Budget:** Single non-interactive agent turn (`--print-timeout 180s`)

## Verbatim Agent Prompt
> Read `package.json`, `index.html`, `src/invite-modal.js`, and `tests/component.test.js`. Implement an accessible **Team Member Invite Dialog & Role Selector** component. Requirements: (1) trigger button (`#open-invite-btn`) opens a modal dialog (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`); (2) keyboard support: `Escape` closes dialog, `Tab` / `Shift+Tab` stays trapped inside the dialog while open, and closing restores focus to `#open-invite-btn`; (3) email + role (`viewer`, `editor`, `admin`) validation with `aria-invalid`, `aria-describedby` error messages, and `aria-live="polite"` status feedback; (4) async submit state (disabled submit + loading label, plus simulated error recovery state). Do not add external npm packages. Ensure `npm test` passes with tests for validation, keyboard/focus state, and submit states.
