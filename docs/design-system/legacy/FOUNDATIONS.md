# Legacy Foundations Register

This is source-backed working evidence about inherited foundations that are outside the active design system. It neither authorizes new reuse nor makes removal safe.

Primary implementation currently lives in `src/styles.css`. Some items below have explicit use permission under the [governance compatibility baseline](../../guidance/DESIGN.md#public-identity-compatibility-baseline); they remain unpromoted.

## Colour And Surface Tokens

The public palette is promoted in `docs/design-system/FOUNDATIONS.md`. Two inherited colour tokens remain in `src/styles.css`, consumed only by the development Documents workspace:

- `--faint`: quiet labels and metadata
- `--cedar-soft`: cedar-related soft emphasis

## Layout And Material Tokens

The inherited `--radius` root token supplies the `.button` border radius in `src/styles.css`.

## Typography And Leading Tokens

The following root tokens are implemented but not promoted:

- `--font-serif`, `--font-sans`, `--font-mono`
- `--type-display`, `--type-page-title`, `--type-section`
- `--type-card-title`
- `--type-body`, `--type-small`
- `--type-label`, `--type-caption`
- `--leading-display`, `--leading-heading`, `--leading-card`, `--leading-body`

The type-size tokens adjust at the current `900px` breakpoint. Public source widely consumes these values, but their exact roles, exceptions, and raw-size overlap remain under `DEBT-20` and `DEBT-21` rather than active design-system authority.

The [promoted reading and section title roles](../FOUNDATIONS.md#typography-foundations) use the inherited font stacks. The raw font tokens remain outside those contracts.

## Global Baseline

`src/styles.css` also owns inherited global box sizing, root scrolling, body typography, heading defaults, paragraph defaults, link behaviour, and reduced-motion rules. Keyboard focus rings come from the promoted site focus ring in `docs/design-system/FOUNDATIONS.md`. Root scrolling is smooth by default and immediate when reduced motion is requested. These rules affect production but have not been promoted as one supported baseline contract.

Last consolidated from current source: 2026-09-17 — unused inherited token cleanup.
