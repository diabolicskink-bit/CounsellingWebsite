# Design

Use this guide for public visual work, new components and design-system changes. The private dashboard follows [Analytics](ANALYTICS.md).

## Visual Direction

- Public pages should belong recognisably to the same site, share implementation for recurring needs, and leave room for creative composition and new components. Use [website-design](../../.agents/skills/website-design/SKILL.md) for fresh creation or redesign.
- Unless the task explicitly changes the visual identity, keep the established fonts, type roles and scale, palette and colour roles, shared navigation and footer, interaction conventions and accessibility baseline. Use the shared values directly rather than copying them or creating page substitutes.
- Take every public colour from the [palette](../../src/design-system/palette.css). Add a palette colour only for a visibly distinct colour with a real role.
- Take every public font, size, weight, line height and letter spacing from the [type scale](../../src/design-system/typography.css), or use a role that already sets them: `.site-reading`, `.site-section-title`, `.site-label` or the hero classes. `h1`, `h2` and `h3` have defaults, so set only what differs.
- Type composed for one page may keep its own size. Set it through the item's hook, such as `--site-hero-statement-size`, or a named page custom property, such as `--home-about-heading-size`, with a short comment saying why. A size close to the scale is not a reason; use the scale.
- Build a page's full-width bands from the [editorial sections](../../src/design-system/sections.css): paper, warm, sage or dark. They set the material, vertical spacing and lower rule. A section with a genuinely different material, such as the Crisis Support emergency panel, keeps its own and reads `--site-section-space`.
- Give an action one of three shapes: a [button](../../src/design-system/button.css), an [arrow link](../../src/design-system/links.css) on its own ruled row, or a [text link](../../src/design-system/links.css). Pages set width, position and surrounding type, and use the button's colour hooks for a special case such as the emergency red. Other controls, such as whole-card links, disclosures and tabs, stay with their page.
- Every hover change uses the [hover timing](../../src/design-system/motion.css), which already respects reduced motion. An arrow that moves on hover is a `.site-arrow`.
- Headings share one colour: `--ink` on light surfaces, through `.site-page`'s `--color-heading`, and the established light heading roles on dark surfaces, which `.site-section-dark` sets for you. Do not give individual headings accent colours.
- Keyboard focus comes from the [focus ring](../../src/design-system/focus.css). Pages set only its documented tokens, and any new dark material gives its content the dark focus colour.
- Reuse a design-system item when it fits the content and role. Related pages should normally share hero foundations and suitable component families; page-specific content alone does not justify another hero or body-text style.
- Develop new components and treatments when they give the content or interaction a clearer, more engaging form: structure, imagery, grids, surfaces, layering, motion and responsive composition are all open, within the site's identity and accessibility.
- Keep genuinely unique work in the page. Judge the result by content fit, visual coherence, accessibility and maintenance cost; new design should earn its complexity.

## The Design System

[src/design-system/](../../src/design-system/) is the design system. Everything in it is supported for reuse and nothing outside it is. The owner reads it at the development-only `/design-system` page; agents read the source.

Each item is documented where it is implemented, in an `@item` comment. A component's comment sits above the component in `Name.tsx`; a stylesheet's items sit above their rules or, in the palette, above their declarations.

```css
/**
 * @item Hero frame
 * @api .site-hero, .site-hero__eyebrow, .site-hero__statement
 * @hooks --site-hero-eyebrow-gap, --site-hero-statement-max-width
 *
 * What the item is for, in one paragraph. The page shows this first.
 *
 * Later paragraphs: how to use it, and what it leaves to pages.
 */
```

| Tag | Lists |
| --- | --- |
| `@item` | The item's name. |
| `@api` | What consumers use: custom properties, classes, or a component as `<Name />`. Each must exist in the item's files and be used in production. |
| `@hooks` | Custom properties consumers may set or read to adjust the item. |
| `@owns` | Internal classes and custom properties. Consumers do not use them. |

A class covers its BEM parts and modifiers, and a colour covers its `-rgb` channel token. Write the text for someone choosing whether and how to use the item: current behaviour, no history, no consumer lists.

[index.css](../../src/design-system/index.css) imports every stylesheet once, in cascade order, and is imported from the application entry. A component pairs `Name.tsx` with `name.css`; related tokens and classes share a topic stylesheet such as `typography.css`. The `/design-system` page shows the topics in that order.

[src/styles.css](../../src/styles.css) holds the application defaults: element defaults, the header and the footer. They are not design-system items.

## Using And Changing It

- Use an item through its `@api` and `@hooks`. Do not copy its values or restyle what it owns.
- A page task may add a shared variant or move a recurring role into the design system when the task directly needs it. Identity changes, broad migrations and removing items need explicit scope; the owner approves identity changes.
- Add an item when the same role recurs across pages, not for a visual likeness alone. Move the implementation into the folder, document it and migrate its consumers so no copy remains.
- Change an item's comment in the same change as its behaviour. `npm run design:usage -- <text>` lists the files that use each matching public identifier or hook, to check.
- Remove an item once nothing uses it: delete its implementation and comment together. Git and [decisions](../memory/DECISIONS.md) keep the history.
- A live example on `/design-system` is optional. Add one to [examples.tsx](../../src/dev/design-system/examples.tsx), keyed by the item's first `@api` identifier and built from the real production code; a colour's contrast pairs go in [colours.tsx](../../src/dev/design-system/colours.tsx).

## Naming

- Prefix site-wide classes with `site-`: a block for the item, `__part` for an owned element, and `--modifier` only for a real variant.
- Name components in PascalCase by role, with a matching kebab-case class root: `<ArticleHero />` owns `.article-hero*`.
- Prefix an item's custom properties with its name, such as `--site-hero-*`. Palette colours keep short semantic names, such as `--cedar` and `--section-warm`.
- Name a role or material, not a technique, route or visual accident: a hero material is a `surface`, not a `background`.
- Page CSS uses the page's own namespace. A similar name does not make a page selector part of the design system.

## Checks

`npm run check:design` reads the design system and reports:

- stylesheets in the folder that `index.css` does not import, and files without an `@item` comment
- `@api`, `@hooks` and `@owns` identifiers missing from the item's code, and `@api` identifiers no production code uses; comments do not count
- classes or custom properties in the folder that no item lists
- public CSS that uses a name an item `@owns`; style a component through its `className` instead
- colour literals in public CSS outside the palette
- type values in public CSS outside the scale; custom properties, `em` sizes, the four weights and resets are allowed
- transitions in public CSS that write their own time, and page underlines with their own distance, colour or thickness
- `:focus-visible` outlines in public CSS that do not use the focus ring tokens

The rules are in [checks.ts](../../src/dev/design-system/checks.ts). `npm run test:node` runs them too, and the `/design-system` page shows their result. Follow [Verification](VERIFICATION.md#shared-design-changes) for build and consumer checks.
