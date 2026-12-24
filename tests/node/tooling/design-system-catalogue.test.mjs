import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  catalogueNames,
  cataloguePaths,
  findUsage,
  identifierKind,
  implementationFiles,
  parseCatalogue,
  recordFields,
} from "../../../src/dev/design-system/catalogue.ts";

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

async function catalogues() {
  return Promise.all(catalogueNames.map(async (name) =>
    parseCatalogue(name, await readFile(new URL(cataloguePaths[name], root), "utf8"))));
}

const record = (heading, implementation) => parseCatalogue("foundations", [
  "## Section", "", `### ${heading}`, "", "- `Contract`: Job.", "- `Boundary`: Edge.",
  `- \`Implementation\`: ${implementation}`, "- `Promoted`: 2026-12-24 — test.",
].join("\n")).records[0];

test("every record has the four fields, recognised identifiers and implementation files that exist", async () => {
  for (const catalogue of await catalogues()) {
    assert.ok(catalogue.records.length, catalogue.name);
    for (const entry of catalogue.records) {
      const name = entry.identifiers.join(", ");
      assert.deepEqual(Object.keys(entry.fields), [...recordFields], name);
      for (const identifier of entry.identifiers) assert.ok(identifierKind(identifier), identifier);
      const files = implementationFiles(entry);
      assert.ok(files.length, `${name} names its implementation`);
      for (const file of files) await access(new URL(file, root));
    }
  }
});

test("every catalogued identifier is still used in production source", async () => {
  const files = await sourceFiles();
  for (const catalogue of await catalogues()) {
    for (const entry of catalogue.records) {
      for (const usage of findUsage(entry, files)) assert.ok(usage.production.length, usage.identifier);
    }
  }
});

test("token use includes the channel token but not similar names or the token's own definition", () => {
  const [usage] = findUsage(record("`--cedar`", "Defined on `:root` in `src/design-system/foundations.css`."), {
    "src/design-system/foundations.css":
      ":root {\n  --cedar-rgb: 35 75 61;\n  --cedar: rgb(var(--cedar-rgb));\n  --site-focus-colour: var(--cedar);\n}",
    "src/pages/home/home.css": ".a { color: var(--cedar-dark); background: rgb(var(--cedar-rgb) / 0.2); }",
    "src/pages/contact/contact.css": ".b { color: var(--cedar-dark); }",
    "src/dev/example.css": ".c { color: var(--cedar); }",
  });
  assert.deepEqual(usage.production, [
    { path: "src/design-system/foundations.css", count: 1 },
    { path: "src/pages/home/home.css", count: 1 },
  ]);
  assert.deepEqual(usage.development, [{ path: "src/dev/example.css", count: 1 }]);
});

test("class and component use excludes the implementation and longer names", () => {
  const classes = findUsage(record("`.site-hero` and `.site-hero__eyebrow`", "In `src/design-system/patterns.css`."), {
    "src/design-system/patterns.css": ".site-hero { display: grid; }",
    "src/pages/home/Home.tsx": '<section className="site-hero site-hero-surface"><p className="site-hero__eyebrow" />',
    "src/pages/home/home.css": ".home .site-hero__statement { margin: 0; }",
  });
  assert.deepEqual(classes.map(({ identifier, production }) => [identifier, production.map(use => use.path)]), [
    [".site-hero", ["src/pages/home/Home.tsx"]],
    [".site-hero__eyebrow", ["src/pages/home/Home.tsx"]],
  ]);

  const [component] = findUsage(record("`<Container />`", "[Container.tsx](../../src/components/Container.tsx)."), {
    "src/components/Container.tsx": "export default function Container() { return <div className=\"container\" />; }",
    "src/pages/home/Home.tsx": "<Container className=\"x\"><ContainerQuery /></Container>",
  });
  assert.deepEqual(component.production, [{ path: "src/pages/home/Home.tsx", count: 1 }]);
});

test("section introductions keep their paragraphs and records keep continued field lines", () => {
  const catalogue = parseCatalogue("patterns", [
    "# Supported Patterns", "", "Catalogue intro.", "", "## Heroes", "", "First paragraph", "continues.", "",
    "Second paragraph.", "", "### `.site-hero`", "", "- `Contract`: One", "  more line.",
  ].join("\n"));
  assert.equal(catalogue.intro, "Catalogue intro.");
  assert.equal(catalogue.sections[0].intro, "First paragraph continues.\n\nSecond paragraph.");
  assert.equal(catalogue.records[0].fields.Contract, "One more line.");
});
