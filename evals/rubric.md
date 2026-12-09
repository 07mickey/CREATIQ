# Design & Engineering Scoring Rubric

Score each of the 11 dimensions from **1 (Poor)** to **5 (Excellent)** independently on blinded submissions.

| Dimension | 1 — Poor | 3 — Adequate | 5 — Excellent |
| :--- | :--- | :--- | :--- |
| **1. Visual Hierarchy** | Flat, competing focal points; unclear primary action. | Clear headings and CTAs; minor crowding or weak section pacing. | Effortless scan path; clear primary/secondary/tertiary emphasis and breathing room. |
| **2. Typography** | Default/inconsistent fonts, weak scale, poor line-length/contrast. | Readable scale and pairing; minor spacing or hierarchy slips. | Purposeful pairing, disciplined scale, comfortable measure (`45–75ch`), crisp rhythm. |
| **3. Colour Consistency** | Clashing or arbitrary colors; unreadable surfaces. | Cohesive palette with minor contrast or token inconsistencies. | Disciplined semantic roles (surface, text, accent, border) with reliable contrast. |
| **4. Originality** | Generic AI-template look (overused gradients, buzzword hero, cookie-cutter cards). | Clean and credible, though somewhat conventional layout. | Distinct art direction and tone tailored to the brief without gimmicks. |
| **5. Layout Quality** | Broken alignment, cramped padding, or arbitrary grid gaps. | Balanced grid with minor alignment or rhythm quirks. | Deliberate spatial system, strong alignment, purposeful asymmetry/whitespace. |
| **6. Responsive Behaviour** | Horizontal overflow, clipped text, or broken mobile nav at `375px`. | Usable on mobile and desktop with minor spacing compromises. | Seamless adaptation across mobile (`375px`), tablet, and desktop (`1280px+`). |
| **7. Accessibility** | Missing landmarks/headings, low contrast, unreachable controls, no focus rings. | Mostly semantic HTML and keyboard-usable; minor ARIA/contrast gaps. | Semantic landmarks, WCAG AA contrast, full keyboard nav, visible focus, `prefers-reduced-motion` respected. |
| **8. Interaction Quality** | Laggy, distracting, or meaningless animations; broken states. | Clean hover/focus states; transitions functional if plain. | Purposeful micro-interactions with clear feedback, zero layout shift, graceful reduced motion. |
| **9. Code Maintainability** | Monolithic file, hardcoded magic values, dead code, bloated dependencies. | Reasonable structure; some repetition or mixed concerns. | Clean component boundaries, semantic CSS/tokens, minimal justified dependencies. |
| **10. Functional Preservation** | Missing required sections, broken links/forms, or altered existing behavior. | Core requirements met; minor edge-case omissions. | Every functional requirement and existing contract works reliably. |
| **11. Unnecessary Complexity** | Heavy runtime libraries/3D/state added where simple HTML/CSS suffices. | Mostly appropriate tooling with minor over-engineering. | Leanest architecture that delivers the experience cleanly. |
