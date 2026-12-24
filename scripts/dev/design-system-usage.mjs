// Lists the source files that use each design-system identifier, read fresh from the catalogues and source.
// Usage: npm run design:usage [-- <text> ...] [-- --dev]
// Text arguments keep only identifiers that contain them; --dev also lists development routes.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogueNames,
  cataloguePaths,
  findUsage,
  groupByArea,
  parseCatalogue,
} from "../../src/dev/design-system/catalogue.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const showDevelopment = args.includes("--dev");
const filters = args.filter(arg => !arg.startsWith("--") || /^--[\w-]+$/.test(arg) && arg !== "--dev");

async function sourceFiles(directory = "src") {
  const files = {};
  for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(files, await sourceFiles(relative));
    else if (/\.(?:tsx?|css)$/.test(entry.name)) files[relative] = await readFile(path.join(root, relative), "utf8");
  }
  return files;
}

const files = await sourceFiles();
const unused = [];

for (const name of catalogueNames) {
  const catalogue = parseCatalogue(name, await readFile(path.join(root, cataloguePaths[name]), "utf8"));
  const lines = [];
  for (const record of catalogue.records) {
    for (const usage of findUsage(record, files)) {
      if (filters.length && !filters.some(filter => usage.identifier.includes(filter))) continue;
      if (!usage.production.length) unused.push(usage.identifier);
      lines.push(`  ${usage.identifier}  ${usage.production.length} production, ${usage.development.length} development`);
      for (const { area, files: names } of groupByArea(usage.production)) lines.push(`    ${area}: ${names.join(", ")}`);
      if (showDevelopment) {
        for (const { area, files: names } of groupByArea(usage.development)) lines.push(`    ${area}: ${names.join(", ")}`);
      }
    }
  }
  if (lines.length) console.log(`${catalogue.title} (${cataloguePaths[name]})\n${lines.join("\n")}\n`);
}

if (unused.length) console.log(`No production use: ${unused.join(", ")}`);
