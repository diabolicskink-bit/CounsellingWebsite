import { checkDesignSystem } from "./checks";
import { findUsage, readDesignSystem, type SourceFiles } from "./registry";

// Development only: every source file, read live so the page cannot fall behind the code. A pattern from the
// project root gives keys from the root too, which are repository paths after the leading slash.
const sourceFiles: SourceFiles = Object.fromEntries(
  Object.entries(import.meta.glob<string>("/src/**/*.{ts,tsx,css}", { eager: true, import: "default", query: "?raw" }))
    .map(([key, text]) => [key.slice(1), text]),
);

export const designSystem = readDesignSystem(sourceFiles);
export const problems = checkDesignSystem(sourceFiles);
export const usageByItem = new Map(designSystem.items.map(item => [item, findUsage(item, sourceFiles)]));
