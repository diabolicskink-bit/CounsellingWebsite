import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyseDesignSystem } from "../../../src/dev/design-system/checks.ts";
import { parseItems, usesOf } from "../../../src/dev/design-system/registry.ts";
import { loadCatalogue } from "../../../src/dev/design-system/registrySource.ts";

const errors = result => result.diagnostics.filter(note => note.level === "error").map(note => note.message);

test("the public design system has no broken dependencies", () => {
  const result = loadCatalogue(fileURLToPath(new URL("../../../", import.meta.url)));
  assert.deepEqual(errors(result), []);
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

const index = "src/design-system/index.css";
const type = "src/design-system/foundations/type.css";
const page = "src/pages/home/Home.tsx";
const styles = "src/pages/home/home.css";
const fixture = {
  "src/main.tsx": 'import "./design-system/index.css";',
  [index]: "@import './foundations/type.css' layer(foundation);\n@import './components/card.css' layer(component);",
  [type]: `/**
 * @item Cedar
 * @api --cedar
 *
 * Accent.
 */
:root { --cedar-rgb: 35 75 61; --cedar: rgb(var(--cedar-rgb)); }
/**
 * @item Label
 * @api .site-label
 * @hooks --label-gap
 *
 * Small label.
 */
.site-label { color: var(--cedar); gap: var(--label-gap, 1em); }`,
  "src/design-system/components/Card.tsx": `/**
 * @item Card
 * @api <Card />
 * @owns .card
 *
 * A card.
 */
export default function Card() { return <div className="card" />; }`,
  "src/design-system/components/card.css": ".card { display: grid; }",
  [page]: '<Card /><p className="site-label" />',
  [styles]: ".home { --label-gap: 2em; }",
};

const analyse = changes => analyseDesignSystem({ ...fixture, ...changes });

test("only active imports register a topic, including quoted imports with layers", () => {
  const result = analyse();
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.topics.map(topic => topic.group), ["Foundations", "Components"]);
  assert.equal(result.topics[1].items[0].name, "Card");
  assert.match(errors(analyse({ "src/main.tsx": "// " + fixture["src/main.tsx"] }))[0], /main.tsx/);
  assert.match(errors(analyse({ [index]: fixture[index] + fixture[index] }))[0], /twice/);
  assert.match(errors(analyse({ [index]: '@import "./missing.css";' }))[0], /missing.css/);
  const disconnected = analyse({ [index]: "/* " + fixture[index] + " */", [styles]: ".home { color: var(--cedar); }" });
  assert.ok(!disconnected.topics.some(topic => topic.files.includes(type)));
  assert.match(errors(disconnected)[0], /--cedar/);
});

test("the catalogue traces same-file roles to public markup and separates overrides and selectors", () => {
  const { usage } = analyse({
    "src/dashboard/shell.css": ":root { --cedar: #111; }",
    "src/dev/demo.css": ".demo { color: var(--cedar); }",
    [styles]: ".home { --label-gap: 3em; color: rgb(var(--cedar-rgb) / 0.1); } .home .site-label { margin: 0; }",
  });
  assert.deepEqual([...usesOf(usage, "--cedar").through.get(".site-label")], [page]);
  assert.deepEqual(usage["--cedar"].map(use => use.kind).sort(), ["Dashboard", "Development", "Public", "System"]);
  assert.deepEqual(usage[".site-label"].map(use => use.kind).sort(), ["Public", "Selector"]);
  assert.ok(usage["--label-gap"].some(use => use.kind === "Customisation" && use.path === styles));
});

test("selectors, comments, private overrides and development examples do not establish public use", () => {
  const result = analyse({
    [page]: '// <Card />\n<div>{/* <Card /> */}<CardList /></div>',
    [styles]: ".site-label { margin: 0; }",
    "src/dashboard/shell.css": ":root { --cedar: #111; }",
    "src/dev/example.tsx": '<Card /><p className="site-label" />',
  });
  assert.deepEqual(errors(result), []);
  const advice = result.diagnostics.map(note => note.message).join("\n");
  assert.match(advice, /No direct .*<Card \/>/);
  assert.match(advice, /No direct .*\.site-label/);
});

test("unknown required properties fail while fallback hooks and inline properties are supported", () => {
  const result = analyse({
    [page]: '<Card /><div style={{ "--offset": 2 }} />',
    [styles]: ".home { top: calc(1px * var(--offset)); gap: var(--local, 2px); }",
  });
  assert.deepEqual(errors(result), []);
  assert.match(errors(analyse({ [type]: fixture[type].replace("--cedar-rgb: 35 75 61;", "") }))[0], /--cedar-rgb/);
  assert.match(errors(analyse({ [styles]: ".home { &:hover { color: var(--cedra); } }" }))[0], /--cedra/);
});

test("experiments and use of private names produce advice without blocking a redesign", () => {
  const result = analyse({
    [page]: '<Card /><div className="card__body" />',
    [styles]: ".home { color: #abc; font-size: 1.23rem; transition: color .3s; }",
    [type]: fixture[type] + "\n.card__body { margin: 0; }",
    "src/design-system/patterns/experiment.css": ".local { color: red; }",
  });
  assert.deepEqual(errors(result), []);
  assert.equal(result.diagnostics.filter(note => note.message.includes("internal .card__body")).length, 2);
  assert.ok(result.diagnostics.some(note => note.message.includes("experiment.css")));
});
