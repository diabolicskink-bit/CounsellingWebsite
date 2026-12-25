import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  checkDesignSystem,
  findUsage,
  itemKind,
  parseItems,
  readDesignSystem,
} from "../../../src/dev/design-system/registry.ts";

const root = new URL("../../../", import.meta.url);

async function sourceFiles(directory = "src") {
  const files = {};
  for (const entry of await readdir(new URL(`${directory}/`, root), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(files, await sourceFiles(path));
    else if (/\.(?:tsx?|css)$/.test(entry.name)) files[path] = await readFile(new URL(path, root), "utf8");
  }
  return files;
}

test("the design system has no problems", async () => {
  assert.deepEqual(checkDesignSystem(await sourceFiles()), []);
});

test("an item comment gives tags, a summary paragraph and later paragraphs", () => {
  const [item] = parseItems("src/design-system/hero.css", [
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
    file: "src/design-system/hero.css",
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

test("usage counts channel tokens and components, but not the item's own files or longer names", () => {
  const [cedar, card] = readDesignSystem(fixture).items;
  const [cedarUsage] = findUsage(cedar, fixture);
  assert.deepEqual(cedarUsage.production, [
    { path: "src/design-system/card.css", count: 1 },
    { path: "src/pages/home/home.css", count: 1 },
  ]);
  assert.deepEqual(cedarUsage.development, [{ path: "src/dev/example.css", count: 1 }]);
  assert.deepEqual(findUsage(card, fixture)[0].production, [{ path: "src/pages/home/Home.tsx", count: 1 }]);
});

test("naming an identifier in a comment neither defines nor uses it", () => {
  const rulesFor = changes => checkDesignSystem({ ...fixture, ...changes }).map(({ rule }) => rule);
  const card = fixture["src/design-system/Card.tsx"];
  assert.deepEqual(rulesFor({ "src/design-system/Card.tsx": card.replace("@owns .card", "@hooks --card-gap\n * @owns .card, .gone") }), ["exists", "exists"]);
  assert.deepEqual(rulesFor({ "src/pages/home/Home.tsx": "// Not a <Card /> yet.\n{/* <Card /> */}\n<div />" }), ["used"]);
  assert.deepEqual(rulesFor({ "src/pages/home/Home.tsx": 'const url = "https://example.com"; <Card />' }), []);
});

test("checks name each kind of fault", () => {
  assert.deepEqual(checkDesignSystem(fixture), []);
  const faults = checkDesignSystem({
    ...fixture,
    "src/design-system/stray.css": ".stray {}",
    "src/design-system/card.css": ".card { color: var(--cedar); }\n.loose { margin: 0; }",
    "src/pages/home/Home.tsx": "<div />",
    "src/pages/home/home.css": ".home { color: #fff; }\n.home a:focus-visible { outline: 2px solid #c00; }",
  });
  assert.deepEqual(faults.map(({ rule }) => rule), ["structure", "used", "covered", "covered", "palette", "palette", "focus"]);
});
