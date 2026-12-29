// npm.cmd run check:design or npm.cmd run design:usage -- <identifier> [--dev]
import { fileURLToPath } from "node:url";
import { usesOf } from "../../src/dev/design-system/registry.ts";
import { loadCatalogue } from "../../src/dev/design-system/registrySource.ts";

const { topics, diagnostics, usage } = loadCatalogue(fileURLToPath(new URL("../../", import.meta.url)));
const [command, ...args] = process.argv.slice(2);

if (command === "check") {
  for (const { level, message } of diagnostics) console.error(`${level}: ${message}`);
  const errors = diagnostics.filter(diagnostic => diagnostic.level === "error").length;
  const count = topics.flatMap(topic => topic.items).length;
  console.log(`Design system: ${count} items, ${errors} errors, ${diagnostics.length - errors} advisory notes.`);
  if (errors) process.exitCode = 1;
} else if (command === "usage") {
  const filters = args.filter(arg => arg !== "--dev");
  const identifiers = Object.keys(usage).filter(id => !filters.length || filters.some(filter => id.includes(filter)));
  for (const id of identifiers) {
    const { uses, through } = usesOf(usage, id);
    console.log(id);
    const visible = uses.filter(use => use.kind !== "Development" || args.includes("--dev"));
    if (!visible.length) console.log("  No matches in the selected sources.");
    for (const { kind, path, via } of visible) {
      console.log(`  ${kind}: ${path}${via ? " (" + via + ")" : ""}`);
    }
    for (const [role, paths] of through) console.log(`  Through ${role}: ${[...paths].join(", ")}`);
  }
  if (!identifiers.length) {
    console.error("No matching public identifier or hook.");
    process.exitCode = 1;
  }
} else {
  console.error("Usage: node scripts/dev/design-system.mjs check | usage [text ...] [--dev]");
  process.exitCode = 1;
}
