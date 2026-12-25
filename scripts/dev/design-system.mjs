// Reads the design system from src/design-system/ and either checks it or lists where it is used.
// npm run check:design                  Lists problems and exits 1 if there are any.
// npm run design:usage [-- <text> ...]  Lists the files that use each public identifier and hook, optionally only
//                                       those containing <text>. Add --dev to list development routes too.

import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkDesignSystem } from "../../src/dev/design-system/checks.ts";
import { findUsage, groupByArea, readDesignSystem } from "../../src/dev/design-system/registry.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = Object.fromEntries(globSync("src/**/*.{ts,tsx,css}", { cwd: root })
  .map(file => [file.replaceAll("\\", "/"), readFileSync(path.join(root, file), "utf8")]));

function check() {
  const problems = checkDesignSystem(files);
  for (const { rule, message } of problems) console.error(`${rule}: ${message}`);
  if (problems.length) process.exitCode = 1;
  else console.log(`Design system: ${readDesignSystem(files).items.length} items, no problems.`);
}

function listUsage(args) {
  const showDevelopment = args.includes("--dev");
  const filters = args.filter(arg => arg !== "--dev");
  const isSelected = identifier => !filters.length || filters.some(filter => identifier.includes(filter));
  let found = false;

  for (const topic of readDesignSystem(files).topics) {
    const usages = topic.items.flatMap(item => findUsage(item, files, [...item.api, ...item.hooks].filter(isSelected)));
    if (!usages.length) continue;
    found = true;
    console.log(`${topic.name} (${topic.files.join(", ")})`);
    for (const { identifier, production, development } of usages) {
      console.log(`  ${identifier}  ${production.length} production, ${development.length} development`);
      for (const { area, names } of groupByArea(showDevelopment ? [...production, ...development] : production)) {
        console.log(`    ${area}: ${names.join(", ")}`);
      }
    }
    console.log();
  }

  if (!found) {
    console.error(`No public identifier or hook contains ${filters.join(" or ")}.`);
    process.exitCode = 1;
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === "check") check();
else if (command === "usage") listUsage(args);
else {
  console.error("Usage: node scripts/dev/design-system.mjs check | usage [text ...] [--dev]");
  process.exitCode = 1;
}
