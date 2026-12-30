/** Run on the development server, in the CLI and in tests. The browser receives only the catalogue. */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { analyseDesignSystem } from "./checks.ts";

export function isDesignSource(path: string) {
  return path === "src/main.tsx" || path === "src/styles.css"
    || /^src\/(design-system|pages|components|dev|dashboard)\/.*\.(tsx|css)$/.test(path)
    || /^src\/(design-system|pages|components)\/.*\.ts$/.test(path);
}

export function loadCatalogue(root: string) {
  const paths = globSync("src/**/*.{css,ts,tsx}", { cwd: root })
    .map(path => path.replaceAll("\\", "/")).filter(isDesignSource).sort();
  return analyseDesignSystem(Object.fromEntries(paths.map(path => [path, readFileSync(join(root, path), "utf8")])));
}
