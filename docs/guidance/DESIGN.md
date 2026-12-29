# Design

Use this guide for public pages and the shared design system. The private dashboard follows [Analytics](ANALYTICS.md).

## Visual Direction

Start with the content and what a visitor needs to do. Look for useful foundations, patterns and components in [the design system](../../src/design-system/), then compose the page around its particular needs. The owner can explore examples at `/design-system` in development. For fresh creation or redesign, use [website-design](../../.agents/skills/website-design/SKILL.md).

- Preserve the site's recognisable identity, navigation and accessibility unless the task explicitly changes them. Prefer the [palette](../../src/design-system/foundations/palette.css), [type scale](../../src/design-system/foundations/typography.css) and established text roles. Headings normally use ink on light materials and the surface's heading colour on dark ones.
- Explore new layouts, materials, typography, imagery, interaction and composition when the content benefits. Local colours, sizing, controls and alternative treatments are legitimate design choices. Keep one-off work local and describe non-obvious decisions where they are made.
- Use [buttons](../../src/design-system/patterns/button.css) and [links](../../src/design-system/patterns/links.css) as starting points. Choose the element by behaviour. A link navigates and a button performs an action.
- Keep keyboard focus visible, including in forced colours. Check text, controls and focus contrast against the actual surrounding material. Respect reduced motion. The [focus ring](../../src/design-system/foundations/focus.css) and [motion](../../src/design-system/foundations/motion.css) already cover common cases.

## The Design System

| Location | Responsibility |
| --- | --- |
| [Foundations](../../src/design-system/foundations/) | Site values and defaults for colour, type, focus, motion and anchor clearance. |
| [Patterns](../../src/design-system/patterns/) | CSS roles that can be combined with different structures and content. |
| [Components](../../src/design-system/components/) | React markup for recurring structure, content or behaviour. Components can use existing patterns or bring their own styles. |
| [Pages](../../src/pages/) | Individual compositions, experiments and patterns specific to a family of pages. |

[The entry](../../src/main.tsx) loads [application defaults](../../src/styles.css) and [the system index](../../src/design-system/index.css). Normal declarations follow the cascade layers `base`, `foundation`, `pattern`, `component`, then unlayered page and shell CSS. Use a local class for layout and adjustments. There is usually no need to add ancestor selectors. The application supplies border-box sizing, text and element defaults, the header height and the shared header and footer. Public focus and underline behaviour use `.site-shell`. A normal public main element uses `.site-page`.

### Composing a page

Use [a section](../../src/design-system/patterns/sections.css) for vertical space and the lower rule. A surface supplies the background and local text, heading, link and focus colours. Either works independently. Existing shorthands such as `.site-section-sage` combine both. A nested light surface restores its own colours. Use `.site-surface-light` for a panel with a custom light background.

```tsx
<section className="site-section site-surface-dark">
  <Container className="page-layout">
    <h2 className="site-section-title">{heading}</h2>
    <div className="site-surface-paper page-panel">{children}</div>
  </Container>
</section>
```

### Choosing a hero

Use the [hero frame](../../src/design-system/patterns/hero.css) for spacing and choose the surface separately. Use [HeroIntro](../../src/design-system/components/HeroIntro.tsx) for an eyebrow followed by a statement. The statement is the `h1` by default. Choose `heading="eyebrow"` if the eyebrow names the page, as it does on Home. Place actions and media alongside the pair.

```tsx
<section className="site-hero site-hero-surface page-opening" aria-labelledby="page-title">
  <Container>
    <HeroIntro eyebrow="Contact and fees" id="page-title">Make an enquiry.</HeroIntro>
  </Container>
</section>
```

Set `--site-hero-statement-size` and `--site-hero-statement-max-width` on the local hero class. Use [Container](../../src/design-system/components/Container.tsx) for gutters and its `className` for a grid. For a single title, split statement or breadcrumb, use the individual CSS roles directly.

- [SpecialistCounsellingHero](../../src/pages/inclusion/SpecialistCounsellingHero.tsx) supplies the shared Contact and Inclusion actions for the three specialist service pages. It stays with that page family.
- [ArticleHero](../../src/design-system/components/ArticleHero.tsx) owns the breadcrumb, title, abstract and publication details of an article.

## Using And Changing It

1. Read the relevant `@item` comments. Prefer the public API and hooks. Use local classes for placement and experiments, and a modifier for a recurring variation. Internal names may change without notice.
2. Keep new ideas in their page while exploring them. Related pages can share a pattern locally for as long as that is useful. Promote it when the same responsibility makes sense across the site.
3. A page task can introduce a directly needed shared item or variant. Update the implementation, its comment and affected consumers together. Keep identity changes, broad migrations and removing supported items within the agreed task scope. Temporarily unused items can remain available during a redesign.
4. Find affected consumers with `npm.cmd run design:usage -- <text>` or the catalogue. Follow [Verification](VERIFICATION.md#shared-design-changes) for build and consumer checks.

### Documenting items

Place an `@item` comment above a component in its TSX file or beside the relevant stylesheet rules. Write a short first paragraph about when to use it. Explain the division of responsibilities, options and any read-only hooks in later paragraphs.

```css
/**
 * @item Hero frame
 * @api .site-hero, .site-hero__eyebrow, .site-hero__statement
 * @hooks --site-hero-eyebrow-gap, --site-hero-statement-max-width
 *
 * Opening roles for an editorial hero.
 *
 * The page arranges its actions, media and following space.
 */
```

| Tag | Meaning |
| --- | --- |
| `@item` | Unique, readable name. |
| `@api` | Supported classes, tokens or a component such as `<Container />`. The first identifier selects the example. |
| `@hooks` | Properties callers can set or read according to the contract. |
| `@owns` | Internal classes and custom properties, including their BEM parts and modifiers. |

When a component needs its own stylesheet, pair `Name.tsx` with `name.css` in the same directory. Import each stylesheet once in [index.css](../../src/design-system/index.css) under the relevant layer. Examples are optional. Add them in [examples.tsx](../../src/dev/design-system/examples.tsx), dynamic controls in [Playground.tsx](../../src/dev/design-system/Playground.tsx) and selected contrast pairs in [colours.tsx](../../src/dev/design-system/colours.tsx). Preview widths exercise container queries. Use the browser viewport for media queries.

## Naming

- Use `site-` for shared style roles, `__part` for elements and `--modifier` for variants.
- Name React components in PascalCase with matching kebab-case classes, such as `ArticleHero` and `.article-hero`.
- Name tokens for their role or material. Prefix hooks with the item name. Use the page's own namespace for local styles.

## Checks

`npm.cmd run check:design` and the focused Node tests use the [same analysis](../../src/dev/design-system/checks.ts) as the catalogue.

- **Errors** cover broken entry imports, invalid public CSS and required CSS property references without a declaration in the scanned sources. Give optional hooks a fallback.
- **Advice** covers incomplete documentation, unregistered stylesheets, unused identifiers, internal names, local colour literals and removed focus outlines. Review the context. Advice does not block changes. Individual typography, spacing, timing and treatments remain open to experimentation.
- **Usage** separates markup and reads, shared dependencies, customisation, selectors, private dashboard and development references. Add `--dev` to the usage command for development matches. Results include direct consumers of shared roles. Dynamic names, runtime style changes and exact cascade behaviour require inspection.
- **Contrast** in the catalogue covers selected colour pairs. Check the full composition, input states and keyboard navigation on the real page.
