# CREATIQ Design-Quality Evaluation Framework

**Current Evaluation Status:** `NOT_RUN` (Specifications and rubric ready; no controlled A/B runs have been executed or fabricated.)

This directory defines a reproducible, blinded A/B protocol to test CREATIQ's central product claim: whether CREATIQ improves the design, accessibility, and engineering decisions of an existing coding agent compared to the same agent running without CREATIQ.

---

## 1. Experiment Design (Controlled A/B)

For each task in [tasks/](./tasks/):
- **Run A (Baseline):** Coding agent runs in a clean copy of the task workspace **without** CREATIQ installed.
- **Run B (CREATIQ-Assisted):** The **same** coding agent, **same** model, **same** tools, and **same** time/turn budget runs in an identical copy of the task workspace **with** CREATIQ installed via its native adapter (`antigravity`, `claude-code`, or `agents-md`).

### Controls
1. Keep model, temperature/settings (where configurable), prompt, and workspace starter identical.
2. Record any unavoidable environment differences (e.g., cached dependencies, network availability) in [results-template.md](./results-template.md).
3. **Blinding:** Rename Run A and Run B outputs to randomized labels (`Submission X`, `Submission Y`) before human review so evaluators do not know which output used CREATIQ.
4. **No inflation bias:** More animations, more npm dependencies, or flashier effects must **not** be scored higher unless they serve hierarchy, usability, and maintainability.

---

## 2. Included Benchmark Tasks

1. [01-creative-agency.md](./tasks/01-creative-agency.md) — **Premium Creative Agency Website** (art direction, editorial typography, restraint, motion discipline).
2. [02-saas-landing.md](./tasks/02-saas-landing.md) — **Professional SaaS / Product Landing Page** (information hierarchy, conversion clarity, accessible pricing/comparison, zero generic AI cliché).
3. [03-personal-portfolio.md](./tasks/03-personal-portfolio.md) — **Expressive Personal Portfolio** (original visual voice, project case-study readability, keyboard & mobile polish).

---

## 3. Reproduction Steps

1. Prepare two clean temporary directories for a task (`run-a/` and `run-b/`).
2. In `run-b/` only, install CREATIQ using the target agent's adapter (`creatiq install run-b --target <adapter> --apply`).
3. Give the coding agent the exact prompt from the task file under an equal time/turn cap.
4. Run automated checks on both outputs (build, lint, keyboard navigation, viewport checks at `375px` and `1280px`).
5. Anonymize and score both outputs using [rubric.md](./rubric.md) and record findings in a copy of [results-template.md](./results-template.md).

---

## 4. Known Limitations

- Human visual/design scoring has inherent subjectivity even when blinded; multi-reviewer averaging is recommended.
- Agent non-determinism across runs means single-run scores are directional rather than statistically conclusive.
- Only rendered applications built in a real browser/agent session should be scored; static code inspection alone cannot verify visual polish or responsive behavior.
