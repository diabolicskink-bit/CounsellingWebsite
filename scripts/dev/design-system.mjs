// Reads the design system from src/design-system/ and either checks it or lists where it is used.
// npm run check:design                  Lists problems and exits 1 if there are any.
// npm run design:usage [-- <text> ...]  Lists the files that use each public identifier, optionally only
//                                       identifiers containing <text>. Add --dev to list development routes too.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkDesignSystem, findUsage, groupByArea, readDesignSystem } from "../../src/dev/design-system/registry.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [command, ...args] = process.argv.slice(2);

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

if (command === "check") {
  const problems = checkDesignSystem(files);
  for (const { rule, message } of problems) console.error(`${rule}: ${message}`);
  if (problems.length) process.exit(1);
  console.log(`Design system: ${readDesignSystem(files).items.length} items, no problems.`);
} else if (command === "usage") {
  const showDevelopment = args.includes("--dev");
  const filters = args.filter(arg => arg !== "--dev");
  for (const topic of readDesignSystem(files).topics) {
    const lines = [];
    for (const item of topic.items) {
      for (const usage of findUsage(item, files)) {
        if (filters.length && !filters.some(filter => usage.identifier.includes(filter))) continue;
        lines.push(`  ${usage.identifier}  ${usage.production.length} production, ${usage.development.length} development`);
        const uses = showDevelopment ? [...usage.production, ...usage.development] : usage.production;
        for (const { area, files: names } of groupByArea(uses)) lines.push(`    ${area}: ${names.join(", ")}`);
      }
    }
    if (lines.length) console.log(`${topic.name} (${topic.files.join(", ")})\n${lines.join("\n")}\n`);
  }
} else {
  console.error("Usage: node scripts/dev/design-system.mjs check | usage [text ...] [--dev]");
  process.exit(1);
}
