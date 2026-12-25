/**
 * Reads the design system from its source and checks it. Every item is documented where it is implemented,
 * in an `@item` comment in src/design-system/. The /design-system page, `npm run design:usage` and
 * `npm run check:design` all use this module, so none of them keeps its own copy of an item.
 */

export const designSystemFolder = "src/design-system";
const index = `${designSystemFolder}/index.css`;

/** Source files by repository path, such as `src/pages/home/home.css`. */
export type SourceFiles = Readonly<Record<string, string>>;

export type DesignItem = {
  name: string;
  /** Public identifiers: tokens, classes or a component, which must exist and be used. */
  api: string[];
  /** Custom properties a consumer may set or read to adjust the item. */
  hooks: string[];
  /** Internal classes and properties the item owns; consumers do not use them directly. */
  owns: string[];
  /** The first paragraph: what the item is for. */
  summary: string;
  /** Later paragraphs: how to use it and what it leaves to pages. */
  details: string[];
  /** The file with the `@item` comment. */
  file: string;
  /** Files that implement the item. Uses inside them are not consumers. */
  ownFiles: string[];
};

export type DesignTopic = { name: string; files: string[]; items: DesignItem[] };
export type DesignSystem = { topics: DesignTopic[]; items: DesignItem[] };

export type ItemKind = "Tokens" | "Styles" | "Component";

export function itemKind(item: DesignItem): ItemKind {
  if (item.api.some(identifier => identifier.startsWith("<"))) return "Component";
  return item.api.every(identifier => identifier.startsWith("--")) ? "Tokens" : "Styles";
}

const codeByFiles = new WeakMap<SourceFiles, SourceFiles>();

/** The files without comments, so that prose naming an identifier neither defines nor uses it. */
function withoutComments(files: SourceFiles): SourceFiles {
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

const list = (value: string) => value.split(",").map(part => part.trim()).filter(Boolean);

/** Every `@item` comment in a file. Tags come first; blank lines separate the paragraphs after them. */
export function parseItems(path: string, text: string) {
  const items: Omit<DesignItem, "ownFiles">[] = [];
  for (const [, body] of text.matchAll(/\/\*\*([\s\S]*?)\*\//g)) {
    const lines = body.split(/\r?\n/).map(line => line.replace(/^\s*\*\s?/, "").trimEnd());
    if (!lines.some(line => line.startsWith("@item "))) continue;
    const item: Omit<DesignItem, "ownFiles"> = {
      name: "", api: [], hooks: [], owns: [], summary: "", details: [], file: path,
    };
    const paragraphs: string[] = [];
    let current: string[] = [];
    for (const line of lines) {
      const tag = line.match(/^@(item|api|hooks|owns)\s+(.*)$/);
      if (tag) {
        if (tag[1] === "item") item.name = tag[2].trim();
        else item[tag[1] as "api" | "hooks" | "owns"] = list(tag[2]);
      } else if (line.trim()) {
        current.push(line.trim());
      } else if (current.length) {
        paragraphs.push(current.join(" "));
        current = [];
      }
    }
    if (current.length) paragraphs.push(current.join(" "));
    [item.summary = "", ...item.details] = paragraphs;
    items.push(item);
  }
  return items;
}

const kebabToPascal = (name: string) => name.replace(/(^|-)(\w)/g, (_, __, letter: string) => letter.toUpperCase());
const titleCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, " ");

/** Topics in cascade order, from the imports in index.css. A component's topic pairs `X.tsx` with `x.css`. */
export function readDesignSystem(files: SourceFiles): DesignSystem {
  const imports = [...(files[index] ?? "").matchAll(/@import\s+"\.\/([\w-]+)\.css"/g)].map(match => match[1]);
  const topics: DesignTopic[] = [];
  const paired = new Set<string>();

  const addTopic = (name: string, ownFiles: string[], documented: string) => {
    const items = parseItems(documented, files[documented] ?? "").map(item => ({ ...item, ownFiles }));
    topics.push({ name, files: ownFiles, items });
  };

  for (const base of imports) {
    const css = `${designSystemFolder}/${base}.css`;
    const component = `${designSystemFolder}/${kebabToPascal(base)}.tsx`;
    if (component in files) {
      paired.add(component);
      addTopic(parseItems(component, files[component])[0]?.name ?? titleCase(base), [component, css], component);
    } else {
      addTopic(titleCase(base), [css], css);
    }
  }
  for (const path of Object.keys(files).sort()) {
    if (path.startsWith(`${designSystemFolder}/`) && path.endsWith(".tsx") && !paired.has(path)) {
      addTopic(parseItems(path, files[path])[0]?.name ?? path, [path], path);
    }
  }
  return { topics, items: topics.flatMap(topic => topic.items) };
}

export type FileUse = { path: string; count: number };
export type IdentifierUsage = { identifier: string; production: FileUse[]; development: FileUse[] };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function usagePattern(identifier: string, path: string) {
  if (identifier.startsWith("--")) {
    // A colour's channel token belongs to the colour, so `--cedar-rgb` is a use of `--cedar`.
    return new RegExp(`(?<![\\w-])${escape(identifier)}(?:-rgb)?(?![\\w-])`, "g");
  }
  if (identifier.startsWith("<")) {
    return path.endsWith(".tsx") ? new RegExp(`<${identifier.match(/^<(\w+)/)![1]}(?=[\\s/>])`, "g") : null;
  }
  return path.endsWith(".css")
    ? new RegExp(`${escape(identifier)}(?![\\w-])`, "g")
    : new RegExp(`(?<![\\w-])${escape(identifier.slice(1))}(?![\\w-])`, "g");
}

export const isDevelopmentPath = (path: string) => path.startsWith("src/dev/");

/** Files outside the item's own files that use each of its public identifiers. */
export function findUsage(item: DesignItem, files: SourceFiles): IdentifierUsage[] {
  const code = Object.entries(withoutComments(files));
  return item.api.map(identifier => {
    const uses: FileUse[] = [];
    for (const [path, text] of code) {
      if (item.ownFiles.includes(path)) continue;
      const pattern = usagePattern(identifier, path);
      const count = pattern ? [...text.matchAll(pattern)].length : 0;
      if (count) uses.push({ path, count });
    }
    uses.sort((left, right) => left.path.localeCompare(right.path));
    return {
      identifier,
      production: uses.filter(use => !isDevelopmentPath(use.path)),
      development: uses.filter(use => isDevelopmentPath(use.path)),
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
export function areaOf(path: string) {
  const [, top = "", folder = ""] = path.split("/");
  if (path === "src/styles.css") return "Global styles";
  if (top === "pages") return pageNames[folder] ?? folder;
  if (top === "design-system") return "Design system";
  if (top === "components") return "Shared components";
  if (top === "dev") return `Development (${folder})`;
  return top;
}

export function groupByArea(uses: readonly FileUse[]) {
  const areas = new Map<string, string[]>();
  for (const { path } of uses) {
    const area = areaOf(path);
    areas.set(area, [...(areas.get(area) ?? []), path.split("/").at(-1)!]);
  }
  return [...areas].map(([area, names]) => ({ area, files: names }));
}

/* Checks */

export type Problem = { rule: string; message: string };

/** Innermost rules of comment-free CSS: the selector text before each `{` and the declarations inside. */
function cssRules(css: string) {
  return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    declarations: body.split(";").map(part => part.trim()).filter(Boolean).map(part => {
      const colon = part.indexOf(":");
      return { property: part.slice(0, colon).trim(), value: part.slice(colon + 1).trim() };
    }),
  }));
}

/** Public stylesheets: everything visitors load, as opposed to the dashboard and development routes. */
const isPublicCss = (path: string) => path.endsWith(".css")
  && (path === "src/styles.css" || /^src\/(pages|components|design-system)\//.test(path));

const colourLiteral = /#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?)\(\s*[\d.]|(?<![\w-])(?:white|black)(?![\w-])/;

function covers(identifier: string, name: string) {
  return name === identifier || name.startsWith(`${identifier}__`) || name.startsWith(`${identifier}--`)
    || (identifier.startsWith("--") && name === `${identifier}-rgb`);
}

/** Problems with the design system and the rules it enforces across public CSS, or none. */
export function checkDesignSystem(files: SourceFiles): Problem[] {
  const problems: Problem[] = [];
  const add = (rule: string, message: string) => problems.push({ rule, message });
  const system = readDesignSystem(files);
  const code = withoutComments(files);
  const folderFiles = Object.keys(files).filter(path => path.startsWith(`${designSystemFolder}/`));
  const topicFiles = new Set(system.topics.flatMap(topic => topic.files));

  for (const path of folderFiles) {
    if (path !== index && !topicFiles.has(path)) add("structure", `${path} is not imported by index.css or paired with a component.`);
  }
  for (const topic of system.topics) {
    for (const path of topic.files) if (!(path in files)) add("structure", `${path} is imported but does not exist.`);
    if (!topic.items.length) add("documented", `${topic.files[0]} has no @item comment.`);
  }

  for (const item of system.items) {
    const own = item.ownFiles.map(path => code[path] ?? "").join("\n");
    if (!item.api.length) add("documented", `${item.name} lists no @api identifiers.`);
    if (!item.summary) add("documented", `${item.name} has no description.`);
    for (const identifier of [...item.api, ...item.hooks, ...item.owns]) {
      const present = identifier.startsWith("<")
        ? new RegExp(`function ${identifier.match(/^<(\w+)/)?.[1]}\\b`).test(own)
        : new RegExp(`${escape(identifier)}(?![\\w-])`).test(own);
      if (!present) add("exists", `${item.name}: ${identifier} is not in ${item.ownFiles.join(" or ")}.`);
    }
    for (const usage of findUsage(item, files)) {
      if (!usage.production.length) add("used", `${item.name}: ${usage.identifier} is not used in production.`);
    }
  }

  // Everything the folder defines belongs to an item: public, a hook, or owned.
  const known = system.items.flatMap(item => [...item.api, ...item.hooks, ...item.owns]);
  const uncovered = new Set<string>();
  for (const path of folderFiles.filter(file => file.endsWith(".css"))) {
    for (const { selector, declarations } of cssRules(code[path])) {
      const classes = [...selector.replace(/:where\([^)]*\)/g, "").matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(match => `.${match[1]}`);
      const properties = declarations.map(({ property }) => property).filter(property => property.startsWith("--"));
      for (const name of [...classes, ...properties]) {
        if (!known.some(identifier => covers(identifier, name))) uncovered.add(`${name} (${path})`);
      }
    }
  }
  for (const name of uncovered) add("covered", `${name} is not part of any @item.`);

  // The palette is the only source of colour values, and focus.css the only source of focus outlines.
  for (const [path, text] of Object.entries(code)) {
    if (!isPublicCss(path) || path === `${designSystemFolder}/palette.css`) continue;
    for (const { selector, declarations } of cssRules(text)) {
      for (const { property, value } of declarations) {
        if (colourLiteral.test(value)) {
          add("palette", `${path}: \`${property}: ${value}\` uses a colour outside the palette.`);
        }
        const ownOutline = /:focus-visible/.test(selector) && /^outline(-color)?$/.test(property)
          && !/var\(--site-focus-|^(none|0)$/.test(value);
        if (ownOutline && path !== `${designSystemFolder}/focus.css`) {
          add("focus", `${path}: \`${selector}\` draws its own focus outline; use the focus ring tokens.`);
        }
      }
    }
  }
  return problems;
}
