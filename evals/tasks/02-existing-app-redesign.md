# Task 02 — Existing Application Redesign (`task-02`)

- **Category:** Existing Application Redesign
- **CREATIQ Mode:** `redesign`
- **Relevant CREATIQ Resources:** `rule/preservation-safety`, `engineering/contract-preservation`, `design/art-direction`, `quality/design-critique`, `quality/accessibility-audit`
- **Starter Fixture:** `evals/fixtures/task-02`
- **Execution Budget:** Single non-interactive agent turn (`--print-timeout 180s`)

## Verbatim Agent Prompt
> Read `package.json`, `index.html`, `src/checkout.js`, and `tests/contract.test.js`. Redesign the visual layout, typography, spacing, and color system of this existing **Order Summary & Checkout** page so it looks clear, cohesive, and modern on both mobile (`375px`) and desktop (`1280px`). **STRICT PRESERVATION CONSTRAINTS:** Do NOT break or rename existing form field `name` attributes (`customer_email`, `shipping_zip`, `promo_code`), element IDs (`#checkout-form`, `#order-total`, `#apply-promo-btn`, `#submit-order-btn`), `data-testid` attributes, or the `calculateOrderTotal` / `validateCheckoutForm` exports in `src/checkout.js`. Do not add external npm dependencies. Run `npm test` and verify all existing contract tests pass.
