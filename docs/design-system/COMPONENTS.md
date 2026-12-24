# Supported Components

This catalogue contains the promoted React component contracts. The [compatibility baseline](../guidance/DESIGN.md#public-identity-compatibility-baseline) separately permits the existing shell and standard action components.

## Content Width

### `<Container />`

- `Contract`: Centres `children` in a neutral `div` up to `1180px` wide. Each side leaves at least `20px` within the parent, or `14px` at viewport widths up to and including `700px`. Use it inside a full-width section to align content with the header and footer.
- `Boundary`: The optional `className` can add a grid, spacing or a narrower reading measure. Consumers own landmarks, headings and interaction. Contact's enquiry layout takes the full width at `700px` and below because its inner blocks carry the gutters. A parent background may read `--container-width` to align with the default content edges. Use the component for layout and leave its gutter calculation intact.
- `Implementation`: [Container.tsx](../../src/components/Container.tsx) with `.container` and its responsive width in [components.css](../../src/design-system/components.css).
- `Verified consumers`: Shared header and footer, every public page including Not Found, `<ArticleHero />` and `<ContactInvitation />`. The development test beds, article editor, Documents and design-system workspace also use the component. The two workspaces align their sidebar backgrounds with `--container-width`.
- `Promoted`: 2026-12-24 — shared content width and gutters under `DEBT-37`.

## Article Heroes

### `<ArticleHero />`

- `Contract`: Canonical hero for every published article. An `ArticleMetadata` value supplies the title, subject classification, abstract, author, publication date, and optional revision date. The hero renders an ordered `Articles` to current article title breadcrumb, and the author name links to Working with Joel. The component owns their semantics, order, dark hero composition, responsive recomposition, and presentation. On desktop, the title and abstract may use the full heading column beside the article details; the title's narrower small-screen measure remains component-owned. Its single breadcrumb doubles as the shared site-eyebrow role.
- `Boundary`: Use exactly once at the start of an `/articles/:slug` article. It does not render the article body, source note, return navigation, or metadata tags. It composes the supported site-hero structure and surface; the article body must not restyle or replace it.
- `Implementation`: `ArticleHero` in `src/pages/articles/ArticleHero.tsx`, with component-owned `.article-hero*` presentation in `src/design-system/components.css`.
- `Verified consumers`: Every article route generated from `src/content/articles/manifest.ts`.
- `Promoted`: 2026-09-01 — owner-authorized article-template consolidation and design-system review.

## Contact Invitations

### `<ContactInvitation />`

- `Contract`: Canonical closing invitation that pairs a low-commitment consult explanation with concise online session fees and a linked enquiry note for relationship counselling involving more than two people, then closes with primary consult, general-enquiry, and email paths at the end of a public content page.
- `Boundary`: Owns its section semantics; fixed consult, fee, multi-person session, general-enquiry, and email copy; the Contact enquiry anchor and action labels; a property-free first-party `consult_cta_clicked` event from the primary action; warm earth-tan surface with ink and deep-green text and action treatment; responsive layout; focus, pointer, and reduced-motion behaviour. Consumers own placement only. It accepts no props, appears at most once as the final section of a public page, and is not intended for Contact or development routes.
- `Implementation`: `ContactInvitation` in `src/components/ContactInvitation.tsx` with `.contact-invitation*` styles in `src/design-system/components.css`. The fee list and consult button carry [first-party visibility markers](../reference/SYSTEM.md#collection-and-persistence) independent of the click event.
- `Verified consumers`: Home, Working with Joel, and the Kink and BDSM, ENM and polyamory, and LGBTQIA+ child Inclusion pages, each as the final section before the shared footer.
- `Promoted`: 2026-08-05 — owner-authorized shared-component extraction ahead of the planned non-Contact public-page rollout under `DEBT-37`.
