# Supported Patterns

This catalogue contains every repeated semantic arrangement currently approved for deliberate reuse. Absence from this file means a selector family or composition is not part of the design system.

## Hero Surfaces

### `.site-hero`, `.site-hero__eyebrow`, and `.site-hero__statement`

- `Contract`: The established public-hero frame and opening roles. `.site-hero` supplies the `40px` vertical frame, content stacking, a `16px` eyebrow-to-statement gap, and the shared dark-hero foreground roles: primary `#fcfcfa`, eyebrow `#c8d9cc`, emphasis `#d9e5d9`, and supporting `rgba(239, 244, 240, 0.86)`. `.site-hero__eyebrow` supplies the uppercase sans label role; `.site-hero__statement` supplies the balanced serif opening statement. The public custom properties are `--site-hero-eyebrow-gap`, `--site-hero-statement-max-width`, `--site-hero-foreground`, `--site-hero-eyebrow-foreground`, `--site-hero-emphasis-foreground`, and `--site-hero-supporting-foreground`.
- `Boundary`: This is deliberately not a complete hero template. It does not own the surface, page-specific statement scale and measure, grid, actions, metadata, supporting-content structure, media, or line breaks. Those remain consumer-owned so the approved Home, Working with Joel, specialist, Articles, Contact, and other hero compositions are not flattened into one visual treatment. Pair it with `.site-hero-surface` for the current dark public surface. Use `.site-hero__statement` for the visual opening statement regardless of whether a route's heading semantics place that role on `h1` or `p`.
- `Implementation`: `.site-hero`, `.site-hero__eyebrow`, and `.site-hero__statement` in `src/design-system/patterns.css`.
- `Verified consumers`: Every current public hero uses the shared frame. Home, Working with Joel, Inclusion, Kink and BDSM, ENM and polyamory, LGBTQIA+, the Articles index, article heroes, Crisis Support, and Contact use the applicable opening roles; Privacy Policy retains its distinct page-owned heading role. The Documents hero and shared development test-bed hero also consume the applicable roles without becoming production consumers.
- `Promoted`: 2026-09-01 — approved public-hero primitives renamed by semantic role and consolidated under `DEBT-37` without changing their established page compositions.

### `.site-hero-surface`

- `Contract`: Shared dark-green hero surface with one restrained sage highlight and a quiet lower boundary.
- `Boundary`: Owns only the surface material, clipping, isolation, lower rule, and the dark [site focus ring](FOUNDATIONS.md#accessibility-foundations) colour for its content. It does not prescribe hero height, padding, grid, copy structure, typography, actions, media, or responsive composition.
- `Implementation`: `.site-hero-surface` in `src/design-system/patterns.css`.
- `Verified consumers`: The hero or opening section on Home, Working with Joel, Inclusion, Kink and BDSM, ENM and polyamory, LGBTQIA+, the Articles index and article heroes, Crisis Support, Contact, and Privacy Policy. The Design System cover, Documents hero, and shared development test-bed hero also use the same surface without becoming production consumers.
- `Promoted`: 2026-08-05 — shared public-hero background promotion under `DEBT-37`.

## Editorial Sections

### `.site-section-warm`

- `Contract`: Primary light editorial section band with a flat warm material, `60px` default vertical rhythm, and quiet lower boundary.
- `Boundary`: Owns the flat `--section-warm` surface, default block padding and `--line` lower boundary. Pages own content, layout and typography. On narrow screens they may reduce the vertical padding or move it to inner regions.
- `Implementation`: `.site-section-warm` in `src/design-system/patterns.css`.
- `Verified consumers`: Home About Vive, Working with Joel introduction, Inclusion chapters, Contact enquiry task, Crisis Support national services and Privacy Policy document body. Specialist pages use it for the Kink and BDSM introduction and situations, ENM and polyamory arrangements and questions, and LGBTQIA+ recognition.
- `Promoted`: 2026-08-05 — shared warm-section promotion under `DEBT-37`.

### `.site-section-sage`

- `Contract`: Alternate light editorial band with a soft chalk highlight over pale sage. It shares the warm section’s `60px` default vertical padding and `--line` lower boundary.
- `Boundary`: Use for a full section. Pages own content, layout and typography and may reduce the vertical padding on narrow screens. Use the [`--section-sage` material](FOUNDATIONS.md#colour-and-material-foundations) directly for flat fills or partial overlays.
- `Implementation`: `.site-section-sage` in `src/design-system/patterns.css`.
- `Verified consumers`: Kink and BDSM regular therapy and questions, ENM and polyamory stance, and LGBTQIA+ assumptions. The LGBTQIA+ section uses `48px` vertical padding at widths up to `700px`.
- `Promoted`: 2026-12-24 — shared editorial sections under `DEBT-37`.

## Framed Portraits

### `.site-portrait`, `.site-portrait--compact`, `.site-portrait__frame` and `.site-portrait__footer`

- `Contract`: A framed photograph of an identified person. Put `.site-portrait` on a `figure` and wrap its `img` in `.site-portrait__frame`. The pattern owns the panel, responsive inset, borders, shadows and cover crop. Add `.site-portrait--compact` to the figure for a smaller standalone portrait with a narrower inset and no inner shadow.
- `Boundary`: Pages own placement, tilt, image source, alternative text and loading priority. Set `--site-portrait-ratio` and `--site-portrait-position` on the figure when the default centred `4 / 4.6` crop needs adjustment. Both can change at page breakpoints.
- `Footer`: A standard portrait can end with one `figcaption` or link carrying `.site-portrait__footer`. It spans the panel and supplies the tinted surface, top rule, chalk foreground and inset dark-surface focus ring. The page supplies its content, type, vertical spacing and link feedback.
- `Implementation`: `.site-portrait` and its parts in `src/design-system/patterns.css` use the [portrait materials](FOUNDATIONS.md#colour-and-material-foundations).
- `Verified consumers`: Home About Vive with a Working with Joel link, Working with Joel introduction with a qualification caption, and compact portraits in the Kink and BDSM introduction and the ENM and polyamory stance section.
- `Promoted`: 2026-12-24 — shared portrait framing under `DEBT-37`.
