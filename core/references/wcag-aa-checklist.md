# WCAG 2.1 AA Practical Checklist

Use this checklist during `accessibility-audit` and `create-interface` / `redesign-preserve` verification.

## 1. Perceivable
- **Color Contrast:**
  - Normal text (< 18pt / < 14pt bold): minimum **4.5:1**.
  - Large text (>= 18pt / >= 14pt bold) and UI components/focus rings/icons: minimum **3:1**.
- **Color Independence:** Never convey status, errors, or chart meaning by color alone; pair with text, icons, or patterns.
- **Text Alternatives:** Meaningful `<img>` elements have descriptive `alt`; decorative icons/images use `alt=""` or `aria-hidden="true"`.
- **Responsive Reflow:** Content reflows cleanly at `320px–375px` width with zero horizontal scrolling for primary reading flows.

## 2. Operable
- **Keyboard Navigation:** Every interactive control (`button`, `a`, `input`, `select`, custom widgets) is reachable via `Tab` and operable via `Enter` / `Space` / `Escape` / Arrow keys as appropriate.
- **Visible Focus:** Never remove `:focus-visible` outlines without providing an equally clear high-contrast replacement.
- **Motion Restraint:** Respect `@media (prefers-reduced-motion: reduce)` for non-essential animations and transitions.

## 3. Understandable
- **Semantic Landmarks & Headings:** One logical `<h1>` per page, sequential heading levels (`h1` -> `h2` -> `h3`), `<header>`, `<nav>`, `<main>`, `<footer>`.
- **Form Labels & Errors:** Every form input has a programmatic `<label>` (or `aria-label`/`aria-labelledby`) and clear inline error messaging (`aria-describedby` / `aria-invalid`).

## 4. Robust
- **Native First:** Prefer native `<button>`, `<a href>`, `<dialog>`, `<details>` over `<div onClick>`.
- **Valid ARIA:** Do not use redundant or conflicting ARIA roles; ensure dynamic regions use `aria-live` appropriately.
