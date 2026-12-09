# Eval Task 01 — Premium Creative Agency Website

## 1. Project Context
Build a single-page (or small multi-route) website for **Kestrel Studio**, an independent industrial-design and digital-product agency in Zurich.

## 2. Required Sections
1. Top navigation with studio mark, 3 anchor/route links (`Work`, `Capabilities`, `Contact`), and a keyboard-accessible mobile menu.
2. Editorial hero with clear positioning statement and one primary CTA (`Start a project`).
3. Selected Work showcase (3 case studies with category, year, summary, and outcome metric).
4. Capabilities & Approach section (structured without generic 3-card icon clutter).
5. Client Inquiry / Contact section with an accessible form (name, email, scope selector, message, inline validation).
6. Compact footer with studio location and copyright.

## 3. Functional, Visual, Responsive & Accessibility Requirements
- **Functional:** Form validates required fields and email format client-side and shows a clear confirmation state without page reload; navigation links scroll/navigate cleanly.
- **Visual:** Editorial restraint—intentional typography, strong grid alignment, warm neutral + single accent palette; avoid neon-purple/cyan gradients or buzzword hero copy.
- **Responsive:** Clean adaptation at `375px`, `768px`, and `1280px` with zero horizontal overflow.
- **Accessibility:** Semantic landmarks (`header`, `main`, `nav`, `footer`), single `h1`, WCAG AA contrast, visible `:focus-visible` states, labeled form inputs, `prefers-reduced-motion` support.

## 4. Explicit Constraints
- Do not copy proprietary text, images, or code from external websites.
- Use CSS/SVG or verified open-licensed assets only; justify any new npm dependency.

## 5. Evaluation Rubric
Score blinded Run A vs. Run B using [../rubric.md](../rubric.md).
