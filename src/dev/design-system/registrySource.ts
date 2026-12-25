import {
  checkDesignSystem,
  findUsage,
  readDesignSystem,
  type DesignItem,
  type IdentifierUsage,
  type SourceFiles,
} from "./registry";

// Development only: every source file, read live so the page cannot fall behind the code. A pattern from the
// project root gives keys from the root too, which are repository paths after the leading slash.
const sourceFiles: SourceFiles = Object.fromEntries(
  Object.entries(import.meta.glob<string>("/src/**/*.{ts,tsx,css}", { eager: true, import: "default", query: "?raw" }))
    .map(([key, text]) => [key.slice(1), text]),
);

export const designSystem = readDesignSystem(sourceFiles);
export const problems = checkDesignSystem(sourceFiles);

const usageCache = new WeakMap<DesignItem, IdentifierUsage[]>();

export function usageOf(item: DesignItem) {
  let usage = usageCache.get(item);
  if (!usage) {
    usage = findUsage(item, sourceFiles);
    usageCache.set(item, usage);
  }
  return usage;
}
