/**
 * Reads the design system from its source. Every item is documented where it is implemented, in an `@item` comment
 * in src/design-system/. The /design-system page, `npm run design:usage` and the checks in checks.ts all use this
 * module, so none of them keeps its own copy of an item.
 */

const folder = "src/design-system/";
export const designSystemIndex = `${folder}index.css`;
export const inDesignSystem = (path: string) => path.startsWith(folder);

/** Source files by repository path, such as `src/pages/home/home.css`. */
export type SourceFiles = Readonly<Record<string, string>>;

type ItemComment = {
  name: string;
  /** Public identifiers: tokens, classes or a component, which must exist and be used. */
  api: string[];
  /** Custom properties a consumer may set or read to adjust the item. */
  hooks: string[];
  /** Internal classes and properties, which consumers do not use. */
  owns: string[];
  /** The first paragraph: what the item is for. */
  summary: string;
  /** Later paragraphs: how to use it and what it leaves to pages. */
  details: string[];
};

export type DesignItem = ItemComment & {
  /** Files that implement the item. Uses inside them are not consumers. */
  ownFiles: string[];
};

export type DesignTopic = { name: string; files: string[]; items: DesignItem[] };
export type DesignSystem = { topics: DesignTopic[]; items: DesignItem[] };

export function itemKind({ api }: DesignItem) {
  if (api.some(identifier => identifier.startsWith("<"))) return "Component";
  return api.every(identifier => identifier.startsWith("--")) ? "Tokens" : "Styles";
}

/** Every `@item` comment in a file. Tags come first; blank lines separate the paragraphs after them. */
export function parseItems(text: string): ItemComment[] {
  const comments = [...text.matchAll(/\/\*\*([\s\S]*?)\*\//g)]
    .map(([, body]) => body.split(/\r?\n/).map(line => line.replace(/^\s*\*/, "").trim()))
    .filter(lines => lines.some(line => line.startsWith("@item ")));

  return comments.map(lines => {
    const tags: Record<string, string> = {};
    const prose: string[] = [];
    for (const line of lines) {
      const [, tag, value] = line.match(/^@(item|api|hooks|owns)\s+(.*)$/) ?? [];
      if (tag) tags[tag] = value;
      else prose.push(line);
    }
    const list = (tag: string) => (tags[tag] ?? "").split(",").map(part => part.trim()).filter(Boolean);
    const [summary = "", ...details] = prose.join("\n").trim().split(/\n{2,}/)
      .map(paragraph => paragraph.replace(/\n/g, " "));
    return { name: tags.item, api: list("api"), hooks: list("hooks"), owns: list("owns"), summary, details };
  });
}

const pascalCase = (name: string) => name.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());
const sentenceCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, " ");

/**
 * Topics in cascade order, from the imports in index.css. A component's topic pairs `Name.tsx` with `name.css` and
 * takes the item's name; a component without a stylesheet follows at the end.
 */
export function readDesignSystem(files: SourceFiles): DesignSystem {
  const readTopic = (ownFiles: string[], stylesheetName?: string): DesignTopic => {
    const [documented] = ownFiles;
    const items = parseItems(files[documented] ?? "").map(item => ({ ...item, ownFiles }));
    return { name: stylesheetName ?? items[0]?.name ?? documented, files: ownFiles, items };
  };

  const imports = [...(files[designSystemIndex] ?? "").matchAll(/@import\s+"\.\/([\w-]+)\.css"/g)];
  const topics = imports.map(([, name]) => {
    const stylesheet = `${folder}${name}.css`;
    const component = `${folder}${pascalCase(name)}.tsx`;
    return component in files ? readTopic([component, stylesheet]) : readTopic([stylesheet], sentenceCase(name));
  });

  const paired = new Set(topics.flatMap(topic => topic.files));
  const unpaired = Object.keys(files).filter(path => inDesignSystem(path) && path.endsWith(".tsx") && !paired.has(path));
  topics.push(...unpaired.sort().map(path => readTopic([path])));

  return { topics, items: topics.flatMap(topic => topic.items) };
}

const codeByFiles = new WeakMap<SourceFiles, SourceFiles>();

/** The files without comments, so that prose naming an identifier neither defines nor uses it. */
export function withoutComments(files: SourceFiles): SourceFiles {
  let code = codeByFiles.get(files);
  if (!code) {
    code = Object.fromEntries(Object.entries(files).map(([path, text]) => [
      path,
      path.endsWith(".css")
        ? text.replace(/\/\*[\s\S]*?\*\//g, "")
        // Require a delimiter before a comment, so URLs and glob strings are left alone.
        : text.replace(/(^|[\s{(,;])\/\*[\s\S]*?\*\//g, "$1").replace(/(^|\s)\/\/.*$/gm, "$1"),
    ]));
    codeByFiles.set(files, code);
  }
  return code;
}

export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The component name in an identifier such as `<Container />`, or undefined for a class or custom property. */
export const componentName = (identifier: string) => identifier.match(/^<(\w+)/)?.[1];

/** Matches a use of an identifier in a stylesheet, or in TypeScript, where a class is written without its dot. */
function usagePattern(identifier: string, stylesheet: boolean) {
  const component = componentName(identifier);
  if (component) return new RegExp(`<${component}(?=[\\s/>])`);
  // A colour's channel token belongs to the colour, so `--cedar-rgb` is a use of `--cedar`.
  if (identifier.startsWith("--")) return new RegExp(`(?<![\\w-])${identifier}(?:-rgb)?(?![\\w-])`);
  return stylesheet
    ? new RegExp(`${escapeRegExp(identifier)}(?![\\w-])`)
    : new RegExp(`(?<![\\w-])${escapeRegExp(identifier.slice(1))}(?![\\w-])`);
}

export type IdentifierUsage = { identifier: string; production: string[]; development: string[] };

/** The files outside the item's own that use each identifier: its public API unless others are given. */
export function findUsage(item: DesignItem, files: SourceFiles, identifiers = item.api): IdentifierUsage[] {
  const consumers = Object.entries(withoutComments(files)).filter(([path]) => !item.ownFiles.includes(path));
  return identifiers.map(identifier => {
    const inStylesheet = usagePattern(identifier, true);
    const inTypeScript = usagePattern(identifier, false);
    const paths = consumers
      .filter(([path, text]) => (path.endsWith(".css") ? inStylesheet : inTypeScript).test(text))
      .map(([path]) => path)
      .sort();
    const isDevelopment = (path: string) => path.startsWith("src/dev/");
    return {
      identifier,
      production: paths.filter(path => !isDevelopment(path)),
      development: paths.filter(isDevelopment),
    };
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
function areaOf(path: string) {
  const [, top = "", folderName = ""] = path.split("/");
  if (path === "src/styles.css") return "Global styles";
  if (top === "pages") return pageNames[folderName] ?? folderName;
  if (top === "design-system") return "Design system";
  if (top === "components") return "Shared components";
  if (top === "dev") return `Development (${folderName})`;
  return top;
}

/** File names grouped by the page or area they belong to. */
export function groupByArea(paths: readonly string[]) {
  const areas = new Map<string, string[]>();
  for (const path of paths) {
    const area = areaOf(path);
    const names = areas.get(area) ?? [];
    areas.set(area, [...names, path.split("/").at(-1)!]);
  }
  return [...areas].map(([area, names]) => ({ area, names }));
}
