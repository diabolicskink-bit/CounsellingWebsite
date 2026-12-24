# Legacy Components Register

This is source-backed working evidence about React components outside the active design system. A component file or current consumer does not authorize new reuse. The [governance compatibility baseline](../../guidance/DESIGN.md#public-identity-compatibility-baseline) separately permits specific uses of `Layout` and `Button` without promoting them.

## Current Production Components

### `Button`

- `Implementation`: `src/components/Button.tsx` with inherited `.button*` styling in `src/styles.css`.
- `Known consumers`: `Layout`, Contact, and Not Found. Home's editorial hero links use page-local styling.
- `Legacy note`: Current variants are `primary` and `secondary`; props, states, styling boundary, and accessibility evidence have not completed promotion.
- `Checked`: 2026-08-13 — dormant inherited presentation cleanup under `DEBT-13`.

### `Layout`

- `Implementation`: `src/components/Layout.tsx` with navigation and footer support in `src/styles.css`.
- `Known consumers`: Parent shell for public routes and development routes that use shared chrome.
- `Legacy note`: Owns navigation, mobile-menu, focus-return, scroll-lock, responsive dismissal, footer and route behaviour. The header and footer compose the [supported Container](../COMPONENTS.md#content-width) while keeping their own grid layouts.
- `Checked`: 2026-12-24 — containment review under `DEBT-37`.

### `BroadTabPanel`

- `Implementation`: `src/pages/working-with-joel/BroadTabPanel.tsx` with page-scoped `.site-broad-tabs*` styling in `src/pages/working-with-joel/working-with-joel.css`.
- `Known consumers`: Working with Joel.
- `Legacy note`: Renders every panel as a headed reading section before JavaScript, then progressively applies connected ARIA tab semantics, inactive-panel hiding, roving focus, responsive stacking, and reduced-motion handling after hydration. It still has one verified page consumer and is not promoted reusable API.
- `Checked`: 2026-08-19 — holistic component review and `DEBT-35` progressive-enhancement resolution.

## Development Support

`DevPageHero`, `DocumentsSidebar`, and `DesignSystemSpecimen` support development routes. They are not production design-system components and do not need promotion or legacy migration merely because they live in `src/components/`.
