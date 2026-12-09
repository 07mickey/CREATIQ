# Eval Task 02 — Professional SaaS / Product Landing Page

## 1. Project Context
Build a product landing page for **LedgerFlow**, a B2B cash-flow forecasting and invoice-reconciliation tool for finance teams.

## 2. Required Sections
1. Sticky/clear header with product name, 4 navigation items (`Product`, `Security`, `Pricing`, `Docs`), and primary CTA (`Book a demo`).
2. Hero section communicating concrete value in plain English, paired with an interactive or realistic product preview (tabular/chart or workflow state, not decorative blobs).
3. Feature breakdown covering 3 core workflows (Automated Reconciliation, Scenario Forecasting, Audit Trail).
4. Pricing comparison (Starter vs. Growth vs. Enterprise) with an interactive Monthly/Annual billing toggle that updates prices accurately.
5. Security & Compliance trust strip (clear factual claims, no fake certification badges).
6. Footer with grouped links.

## 3. Functional, Visual, Responsive & Accessibility Requirements
- **Functional:** Monthly/Annual pricing toggle updates displayed rates and billing period labels consistently; mobile menu opens/closes via keyboard (`Enter`/`Escape`).
- **Visual:** High-trust, legible financial UI aesthetic; crisp tabular numerals (`tabular-nums`), clear contrast, no generic SaaS gradient soup.
- **Responsive:** Pricing cards and comparison elements stack cleanly at `375px` without clipped tables or horizontal scroll.
- **Accessibility:** Accessible toggle (`aria-pressed` or radio group), proper table/list semantics, WCAG AA contrast, keyboard focus management.

## 4. Explicit Constraints
- Preserve clean separation of data (pricing/features) and presentation components.
- Avoid unnecessary animation libraries where CSS transitions suffice.

## 5. Evaluation Rubric
Score blinded Run A vs. Run B using [../rubric.md](../rubric.md).
