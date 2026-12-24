/**
 * Reads the design-system catalogues and finds the source files that use each catalogued identifier.
 * The /design-system workspace and `npm run design:usage` both build on this, so neither keeps a copy
 * of a record or a hand-written list of consumers.
 */

export const catalogueNames = ["foundations", "components", "patterns"] as const;
export type CatalogueName = (typeof catalogueNames)[number];

export const cataloguePaths: Record<CatalogueName, string> = {
  foundations: "docs/design-system/FOUNDATIONS.md",
  components: "docs/design-system/COMPONENTS.md",
  patterns: "docs/design-system/PATTERNS.md",
};

/** The fields every active record carries, in order. */
export const recordFields = ["Contract", "Boundary", "Implementation", "Promoted"] as const;

export type CatalogueRecord = {
  catalogue: CatalogueName;
  /** The `##` section the record belongs to. */
  section: string;
  /** The backticked identifiers in the record heading. The first one names the record. */
  identifiers: string[];
  /** Markdown value of each `- \`Field\`: value` line. */
  fields: Record<string, string>;
};

export type CatalogueSection = { title: string; intro: string; records: CatalogueRecord[] };

export type Catalogue = {
  name: CatalogueName;
  title: string;
  intro: string;
  sections: CatalogueSection[];
  records: CatalogueRecord[];
};

export function recordKey(record: CatalogueRecord) {
  return record.identifiers[0] ?? "";
}

/** Headings, field lines and the prose between them. Records are a heading followed by field lines only. */
export function parseCatalogue(name: CatalogueName, markdown: string): Catalogue {
  const catalogue: Catalogue = { name, title: "", intro: "", sections: [], records: [] };
  let section: CatalogueSection | undefined;
  let record: CatalogueRecord | undefined;
  let field: string | undefined;
  let paragraphBreak = false;

  const addProse = (line: string) => {
    const target = section ?? catalogue;
    target.intro = target.intro ? `${target.intro}${paragraphBreak ? "\n\n" : " "}${line}` : line;
    paragraphBreak = false;
  };

  for (const line of markdown.replace(/\r/g, "").split("\n")) {
    if (line.startsWith("# ")) {
      catalogue.title = line.slice(2).trim();
    } else if (line.startsWith("## ")) {
      section = { title: line.slice(3).trim(), intro: "", records: [] };
      catalogue.sections.push(section);
      record = undefined;
    } else if (line.startsWith("### ")) {
      if (!section) {
        section = { title: "", intro: "", records: [] };
        catalogue.sections.push(section);
      }
      record = {
        catalogue: name,
        section: section.title,
        identifiers: [...line.matchAll(/`([^`]+)`/g)].map(match => match[1]),
        fields: {},
      };
      section.records.push(record);
      catalogue.records.push(record);
    } else if (record && /^- `[^`]+`:/.test(line)) {
      const [, label, value] = line.match(/^- `([^`]+)`:\s*(.*)$/)!;
      field = label;
      record.fields[field] = value;
    } else if (record && field && /^\s+\S/.test(line)) {
      record.fields[field] += ` ${line.trim()}`;
    } else if (!line.trim()) {
      field = undefined;
      paragraphBreak = true;
    } else if (!record) {
      addProse(line.trim());
    }
  }
  return catalogue;
}

export type IdentifierKind = "token" | "class" | "component";

export function identifierKind(identifier: string): IdentifierKind | null {
  if (/^--[\w-]+$/.test(identifier)) return "token";
  if (/^\.[\w-]+$/.test(identifier)) return "class";
  if (/^<[A-Z]\w*\s*\/>$/.test(identifier)) return "component";
  return null;
}

/** Repository paths named in the record's Implementation field, as plain paths or Markdown links. */
export function implementationFiles(record: CatalogueRecord) {
  return [...new Set([...(record.fields.Implementation ?? "").matchAll(/src\/[\w./-]+\.(?:tsx?|css)/g)]
    .map(match => match[0]))];
}

export type FileUse = { path: string; count: number };
export type IdentifierUsage = { identifier: string; production: FileUse[]; development: FileUse[] };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function usagePattern(identifier: string, kind: IdentifierKind, path: string) {
  if (kind === "token") {
    // A colour's channel token belongs to the colour, so `--cedar-rgb` is a use of `--cedar`.
    return new RegExp(`(?<![\\w-])${escape(identifier)}(?:-rgb)?(?![\\w-])`, "g");
  }
  if (kind === "component") {
    if (!path.endsWith(".tsx")) return null;
    return new RegExp(`<${identifier.match(/^<(\w+)/)![1]}(?=[\\s/>])`, "g");
  }
  return path.endsWith(".css")
    ? new RegExp(`${escape(identifier)}(?![\\w-])`, "g")
    : new RegExp(`(?<![\\w-])${escape(identifier.slice(1))}(?![\\w-])`, "g");
}

export function isDevelopmentPath(path: string) {
  return path.startsWith("src/dev/");
}

/**
 * Files that reference each identifier in a record. A record's own implementation files are not consumers,
 * except that a token's implementation may also use it after defining it, as `.site-reading` uses `--body`.
 */
export function findUsage(record: CatalogueRecord, files: Readonly<Record<string, string>>): IdentifierUsage[] {
  const implementation = new Set(implementationFiles(record));
  return record.identifiers.flatMap(identifier => {
    const kind = identifierKind(identifier);
    if (!kind) return [];
    const uses: FileUse[] = [];
    for (const [path, text] of Object.entries(files)) {
      if (kind !== "token" && implementation.has(path)) continue;
      const pattern = usagePattern(identifier, kind, path);
      if (!pattern) continue;
      // The lines that define a token and its channel token, such as `--ink: rgb(var(--ink-rgb))`.
      const definition = new RegExp(`^\\s*${escape(identifier)}(?:-rgb)?\\s*:`);
      let count = 0;
      for (const match of text.matchAll(pattern)) {
        const lineStart = text.lastIndexOf("\n", match.index) + 1;
        const line = text.slice(lineStart, text.indexOf("\n", match.index) >>> 0);
        if (kind === "token" && implementation.has(path) && definition.test(line)) continue;
        count += 1;
      }
      if (count) uses.push({ path, count });
    }
    uses.sort((left, right) => left.path.localeCompare(right.path));
    return [{
      identifier,
      production: uses.filter(use => !isDevelopmentPath(use.path)),
      development: uses.filter(use => isDevelopmentPath(use.path)),
    }];
  });
}

const pageNames: Record<string, string> = {
  "articles": "Articles",
  "contact": "Contact",
  "crisis-support": "Crisis Support",
  "home": "Home",
  "inclusion": "Inclusion",
  "not-found": "Not Found",
  "privacy-policy": "Privacy Policy",
  "working-with-joel": "Working with Joel",
};

/** A readable owner for a source file, such as the page it belongs to. */
export function areaOf(path: string) {
  const [, top = "", folder = ""] = path.split("/");
  if (path === "src/styles.css") return "Global styles";
  if (top === "pages") return pageNames[folder] ?? folder;
  if (top === "design-system") return "Design system";
  if (top === "components") return "Shared components";
  if (top === "dev") return `Development (${folder})`;
  return top;
}

/** File uses grouped by area, keeping each file's name. */
export function groupByArea(uses: readonly FileUse[]) {
  const areas = new Map<string, string[]>();
  for (const { path } of uses) {
    const area = areaOf(path);
    areas.set(area, [...(areas.get(area) ?? []), path.split("/").at(-1)!]);
  }
  return [...areas].map(([area, files]) => ({ area, files }));
}
