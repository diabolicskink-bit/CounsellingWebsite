import componentsMarkdown from "../../../docs/design-system/COMPONENTS.md?raw";
import foundationsMarkdown from "../../../docs/design-system/FOUNDATIONS.md?raw";
import patternsMarkdown from "../../../docs/design-system/PATTERNS.md?raw";
import designMarkdown from "../../../docs/guidance/DESIGN.md?raw";
import {
  findUsage,
  parseCatalogue,
  type Catalogue,
  type CatalogueName,
  type CatalogueRecord,
  type IdentifierUsage,
} from "./catalogue";

export const catalogues: Record<CatalogueName, Catalogue> = {
  foundations: parseCatalogue("foundations", foundationsMarkdown),
  components: parseCatalogue("components", componentsMarkdown),
  patterns: parseCatalogue("patterns", patternsMarkdown),
};

/** Vite keys glob results relative to this module, so `./x` and `../x` as well as `../../x`. */
function repositoryPath(globKey: string) {
  const parts = ["src", "dev", "design-system"];
  for (const part of globKey.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}

// Development only: every source file, so usage is read live and cannot fall behind the code.
const sourceFiles = Object.fromEntries(
  Object.entries(import.meta.glob("../../**/*.{ts,tsx,css}", { eager: true, import: "default", query: "?raw" }))
    .map(([key, text]) => [repositoryPath(key), text as string]),
);

const usageCache = new WeakMap<CatalogueRecord, IdentifierUsage[]>();

export function usageOf(record: CatalogueRecord) {
  let usage = usageCache.get(record);
  if (!usage) {
    usage = findUsage(record, sourceFiles);
    usageCache.set(record, usage);
  }
  return usage;
}

/** The numbered steps under the design guide's Promotion Workflow heading. */
export const promotionSteps = (designMarkdown.replace(/\r/g, "").split(/^## /m)
  .find(section => section.startsWith("Promotion Workflow")) ?? "")
  .split("\n")
  .flatMap(line => line.match(/^\d+\.\s+(.*)$/)?.slice(1) ?? []);
