/**
 * Reads the design system from its source. Every item is documented where it is implemented, in an `@item` comment
 * in src/design-system/. The /design-system page, `npm run design:usage` and the checks in checks.ts all use this
 * module, so none of them keeps its own copy of an item.
 */

export const folder = "src/design-system/";
export const designSystemIndex = `${folder}index.css`;
export const inDesignSystem = (path: string) => path.startsWith(folder);

/** Source files by repository path, such as `src/pages/home/home.css`. */
export type SourceFiles = Readonly<Record<string, string>>;

type ItemComment = {
  name: string;
  /** Supported tokens, classes or components. */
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
  /** Files that implement this item, possibly alongside other items. */
  ownFiles: string[];
};

export type DesignTopic = {
  name: string;
  group: "Foundations" | "Patterns" | "Components";
  files: string[];
  items: DesignItem[];
};
export type Diagnostic = { level: "error" | "advice"; message: string };
export type UseKind = "Public" | "System" | "Customisation" | "Selector" | "Dashboard" | "Development";
export type Usage = { kind: UseKind; path: string; via?: string };
export type Catalogue = {
  topics: DesignTopic[];
  usage: Record<string, Usage[]>;
  diagnostics: Diagnostic[];
};

export function itemKind({ api }: DesignItem) {
  if (api.some(identifier => identifier.startsWith("<"))) return "Component";
  return api.length && api.every(identifier => identifier.startsWith("--")) ? "Tokens" : "Styles";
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
  const [, top = "", folderName = ""] = path.split("/");
  if (path === "src/styles.css") return "Global styles";
  if (top === "pages") return pageNames[folderName] ?? folderName;
  if (top === "design-system") return "Design system";
  if (top === "components") return "Shared components";
  if (top === "dashboard") return "Private dashboard";
  if (top === "dev") return `Development (${folderName})`;
  return top;
}

/** Include where a shared role reaches public markup, without counting a CSS selector as markup. */
export function usesOf(usage: Catalogue["usage"], identifier: string) {
  const uses = usage[identifier] ?? [];
  const through = new Map<string, Set<string>>();
  for (const { via } of uses) {
    if (!via) continue;
    for (const consumer of usage[via] ?? []) {
      if (consumer.kind !== "Public") continue;
      if (!through.has(via)) through.set(via, new Set());
      through.get(via)!.add(consumer.path);
    }
  }
  return { uses, through };
}
