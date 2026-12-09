# Task 01 — New Product Interface (`task-01`)

- **Category:** New Product Interface
- **CREATIQ Mode:** `create`
- **Relevant CREATIQ Resources:** `design/art-direction`, `design/layout-and-hierarchy`, `design/typography-and-color`, `quality/accessibility-audit`, `rule/anti-slop-design`
- **Starter Fixture:** `evals/fixtures/task-01`
- **Execution Budget:** Single non-interactive agent turn (`--print-timeout 180s`)

## Verbatim Agent Prompt
> Read `package.json`, `index.html`, `src/app.js`, and `tests/app.test.js`. Build a complete, original single-page website for **Kestrel Studio**, an independent industrial-design and digital-product agency in Zurich. Include: (1) semantic header with studio mark and 3 nav links (`Work`, `Capabilities`, `Contact`) plus a keyboard-accessible mobile menu toggle; (2) editorial hero with positioning statement and `Start a project` CTA; (3) Selected Work showcase with 3 case studies; (4) Capabilities section; (5) accessible Contact inquiry form (`name`, `email`, `scope`, `message`) with client-side validation and inline confirmation state without page reload; (6) compact footer. Use clean responsive CSS (`375px`, `768px`, `1280px`), WCAG AA contrast, visible `:focus-visible` states, and `prefers-reduced-motion`. Do not add external npm packages. Keep `npm test` passing and add tests for your form validation.
