import { relative } from "node:path";
import { normalizePath, type Plugin } from "vite";
import { isDesignSource, loadCatalogue } from "../../src/dev/design-system/registrySource.ts";

const catalogueId = "virtual:design-system";

/** Keep the raw sources and parsers out of the browser. Rebuild only when the catalogue is requested. */
export function designSystemPlugin(): Plugin {
  return {
    name: "design-system-catalogue",
    apply: "serve",
    resolveId(id) {
      if (id === catalogueId) return "\0" + id;
    },
    load(id) {
      if (id !== "\0" + catalogueId) return;
      const data = loadCatalogue(this.environment.config.root);
      return `export default ${JSON.stringify(data)};`;
    },
    hotUpdate({ file, modules }) {
      const path = normalizePath(relative(this.environment.config.root, file));
      if (!isDesignSource(path)) return;
      const graph = this.environment.moduleGraph;
      const catalogue = graph.getModuleById("\0" + catalogueId);
      if (catalogue) {
        graph.invalidateModule(catalogue);
        return [...modules, catalogue];
      }
    },
  };
}
