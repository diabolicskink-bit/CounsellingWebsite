import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkDesignSystem } from "../../../src/dev/design-system/checks.ts";
import { findUsage, itemKind, parseItems, readDesignSystem } from "../../../src/dev/design-system/registry.ts";

const root = new URL("../../../", import.meta.url);

test("the design system has no problems", () => {
  const paths = globSync("src/**/*.{ts,tsx,css}", { cwd: fileURLToPath(root) }).map(path => path.replaceAll("\\", "/"));
  const files = Object.fromEntries(paths.map(path => [path, readFileSync(new URL(path, root), "utf8")]));
  assert.ok(paths.includes("src/design-system/index.css"));
  assert.deepEqual(checkDesignSystem(files), []);
});

test("an item comment gives tags, a summary paragraph and later paragraphs", () => {
  const [item] = parseItems([
    "/**", " * @item Hero frame", " * @api .site-hero, .site-hero__eyebrow", " * @hooks --site-hero-gap",
    " *", " * Shared hero spacing", " * and type.", " *", " * Pages own colour.", " */", ".site-hero {}",
    "/* An ordinary comment. */",
  ].join("\r\n"));
  assert.deepEqual(item, {
    name: "Hero frame",
    api: [".site-hero", ".site-hero__eyebrow"],
    hooks: ["--site-hero-gap"],
    owns: [],
    summary: "Shared hero spacing and type.",
    details: ["Pages own colour."],
  });
});

// A small design system: a palette, a component paired with its stylesheet, and one page using both.
const fixture = {
  "src/design-system/index.css": '@import "./palette.css";\n@import "./card.css";\n',
  "src/design-system/palette.css": "/**\n * @item Cedar\n * @api --cedar\n *\n * Accent.\n */\n:root { --cedar-rgb: 35 75 61; --cedar: rgb(var(--cedar-rgb)); }",
  "src/design-system/Card.tsx": "/**\n * @item Card\n * @api <Card />\n * @owns .card\n *\n * A card.\n */\nexport default function Card() { return <div className=\"card\" />; }",
  "src/design-system/card.css": ".card { color: var(--cedar); }\n.card__title { margin: 0; }",
  "src/pages/home/Home.tsx": "<Card /><CardList />",
  "src/pages/home/home.css": ".home { background: rgb(var(--cedar-rgb) / 0.2); border-color: var(--cedar-dark); }",
  "src/dev/example.css": ".x { color: var(--cedar); }",
};

test("topics follow index.css and pair a component with its stylesheet", () => {
  const { topics } = readDesignSystem(fixture);
  assert.deepEqual(topics.map(({ name, files }) => [name, files]), [
    ["Palette", ["src/design-system/palette.css"]],
    ["Card", ["src/design-system/Card.tsx", "src/design-system/card.css"]],
  ]);
  assert.deepEqual(topics.map(topic => itemKind(topic.items[0])), ["Tokens", "Component"]);
});

test("usage includes channel tokens and components, but not the item's own files or longer names", () => {
  const [cedar, card] = readDesignSystem(fixture).items;
  const [cedarUsage] = findUsage(cedar, fixture);
  assert.deepEqual(cedarUsage.production, ["src/design-system/card.css", "src/pages/home/home.css"]);
  assert.deepEqual(cedarUsage.development, ["src/dev/example.css"]);
  assert.deepEqual(findUsage(card, fixture)[0].production, ["src/pages/home/Home.tsx"]);
});

test("naming an identifier in a comment neither defines nor uses it", () => {
  const rulesFor = changes => checkDesignSystem({ ...fixture, ...changes }).map(({ rule }) => rule);
  const card = fixture["src/design-system/Card.tsx"];
  assert.deepEqual(rulesFor({ "src/design-system/Card.tsx": card.replace("@owns .card", "@hooks --card-gap\n * @owns .card, .gone") }), ["exists", "exists"]);
  assert.deepEqual(rulesFor({ "src/pages/home/Home.tsx": "// Not a <Card /> yet.\n{/* <Card /> */}\n<div />" }), ["used"]);
  assert.deepEqual(rulesFor({ "src/pages/home/Home.tsx": 'const url = "https://example.com"; <Card />' }), []);
});

/** The problems one declaration in a page's CSS causes under one rule. */
const pageProblems = (rule, declaration) => checkDesignSystem({
  ...fixture,
  "src/pages/home/home.css": `${fixture["src/pages/home/home.css"]}\n.home p { ${declaration}; }`,
}).filter(problem => problem.rule === rule);

test("type comes from the scale or a named custom property", () => {

  for (const allowed of [
    "font-size: var(--home-statement-size)", "font-size: 0.9em", "font-weight: 600", "font-weight: inherit",
    "line-height: 1", "letter-spacing: 0", "font: inherit", "--home-statement-size: 3.85rem",
  ]) assert.deepEqual(pageProblems("type", allowed), [], allowed);

  for (const loose of [
    "font-size: 0.9rem", "font-size: clamp(1rem, 2vw, 2rem)", "font-weight: 650", "line-height: 1.52",
    "letter-spacing: -0.03em", "font-family: Georgia, serif", "font: 700 1rem serif",
  ]) assert.equal(pageProblems("type", loose).length, 1, loose);
});

test("transitions and underlines come from the shared timing and text link", () => {
  for (const allowed of ["transition: none", "transition: color var(--site-hover-timing), top var(--card-2s)", "animation: rise 220ms ease"]) {
    assert.deepEqual(pageProblems("motion", allowed), [], allowed);
  }
  for (const loose of ["transition: color 180ms ease", "transition: color .2s", "transition-duration: 1s"]) {
    assert.equal(pageProblems("motion", loose).length, 1, loose);
  }
  for (const allowed of ["text-decoration: underline", "text-decoration: none"]) {
    assert.deepEqual(pageProblems("link", allowed), [], allowed);
  }
  for (const loose of ["text-underline-offset: 4px", "text-decoration-color: currentColor", "text-decoration: underline 2px"]) {
    assert.equal(pageProblems("link", loose).length, 1, loose);
  }
});

test("checks name each kind of fault", () => {
  assert.deepEqual(checkDesignSystem(fixture), []);
  const faults = checkDesignSystem({
    ...fixture,
    "src/design-system/stray.css": ".stray {}",
    "src/design-system/card.css": ".card { color: var(--cedar); }\n.loose { margin: 0; }",
    "src/pages/home/Home.tsx": "<div />",
    "src/pages/home/home.css": ".home .card__title { color: oklch(0.6 0.1 150); }\n.home h2 { font-size: 1.93rem; }\n.home a { transition: color 1s; text-underline-offset: 5px; }\n.home a:focus-visible { outline: 2px solid #c00; }",
  });
  assert.deepEqual(
    faults.map(({ rule }) => rule),
    ["structure", "used", "covered", "covered", "owned", "palette", "type", "motion", "link", "palette", "focus"],
  );
});
