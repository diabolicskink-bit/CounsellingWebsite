import { parse, type Root } from "postcss";
import ts from "typescript";
import {
  designSystemIndex, folder, inDesignSystem, parseItems,
  type Catalogue, type DesignTopic, type Diagnostic, type SourceFiles, type UseKind,
} from "./registry.ts";

const pascalCase = (name: string) => name.replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase());
const sentenceCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, " ");

function readTopics(files: SourceFiles, index: Root | undefined, report: (problem: Diagnostic) => void) {
  const topics: DesignTopic[] = [];
  const included = new Set([designSystemIndex]);
  function addTopic(paths: string[], title?: string) {
    const [first] = paths;
    const items = parseItems(files[first]).map(item => ({ ...item, ownFiles: paths }));
    const group = first.endsWith(".tsx") ? "Components" : first.startsWith(folder + "foundations/") ? "Foundations" : "Patterns";
    topics.push({ group, files: paths, name: title ?? items[0]?.name ?? first, items });
    for (const path of paths) included.add(path);
    if (!items.length) report({ level: "advice", message: first + " has no @item description." });
  }

  if (!(designSystemIndex in files)) report({ level: "error", message: "Missing " + designSystemIndex });
  index?.walkAtRules("import", rule => {
    const relative = rule.params.match(/^(?:url\(\s*)?["']?(?:\.\/)?([\w/-]+\.css)\b/)?.[1];
    if (!relative) {
      report({ level: "error", message: "Cannot resolve the design system import " + rule.params });
      return;
    }
    const stylesheet = folder + relative;
    if (!(stylesheet in files) || included.has(stylesheet)) {
      report({ level: "error", message: stylesheet + (included.has(stylesheet) ? " is imported twice." : " is missing.") });
      return;
    }
    const name = relative.split("/").at(-1)!.slice(0, -4);
    const component = stylesheet.slice(0, stylesheet.lastIndexOf("/") + 1) + pascalCase(name) + ".tsx";
    if (component in files) addTopic([component, stylesheet]);
    else addTopic([stylesheet], sentenceCase(name));
  });

  for (const path of Object.keys(files).filter(inDesignSystem)) {
    if (included.has(path)) continue;
    if (path.endsWith(".tsx")) addTopic([path]);
    if (path.endsWith(".css")) report({ level: "advice", message: path + " is outside the stylesheet entry." });
  }
  return { topics, included };
}

const classesIn = (selector: string) => selector.match(/\.[a-zA-Z_][\w-]*/g) ?? [];
const propertiesIn = (value: string) => value.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g);
const classRoot = (name: string) => name.startsWith(".") ? name.split(/__|--/)[0] : name;
const tokenName = (name: string) => name.startsWith("--") ? name.replace(/-rgb$/, "") : name;

/** Index literal JSX, class lists and inline custom properties. Dynamic class names can be absent. */
function readMarkup(path: string, source: string, record: (id: string, kind: UseKind) => void) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  const definitions = new Set<string>();
  let imports = 0;
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)
        && node.moduleSpecifier.text === "./design-system/index.css") imports++;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      record("<" + node.tagName.getText(file) + " />", "Public");
    }
    if (ts.isFunctionDeclaration(node) && node.name) definitions.add("<" + node.name.text + " />");
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) definitions.add("<" + node.name.text + " />");
    if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name) && node.name.text.startsWith("--")) {
      definitions.add(node.name.text);
      record(node.name.text, "Customisation");
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      for (const name of node.text.split(/\s+/)) {
        if (/^[\w-]+$/.test(name)) record("." + name, "Public");
      }
      for (const [, name] of propertiesIn(node.text)) record(name, "Public");
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return { definitions, imports };
}

/** Keep a single, serialisable result for the page, CLI and tests. Only broken wiring blocks a redesign. */
export function analyseDesignSystem(files: SourceFiles): Catalogue {
  const diagnostics: Diagnostic[] = [];
  const advise = (message: string) => diagnostics.push({ level: "advice", message });
  const error = (message: string) => diagnostics.push({ level: "error", message });
  const styles = new Map<string, Root>();
  for (const [path, text] of Object.entries(files)) {
    if (!path.endsWith(".css")) continue;
    try {
      styles.set(path, parse(text, { from: path }));
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (/^src\/(dev|dashboard)\//.test(path)) advise(message);
      else error(message);
    }
  }
  const { topics, included } = readTopics(files, styles.get(designSystemIndex), problem => diagnostics.push(problem));
  const items = topics.flatMap(topic => topic.items);
  const usage: Catalogue["usage"] = Object.create(null);
  const owners = new Map<string, string[]>();
  const definitions = new Map<string, Set<string>>();
  const required = new Map<string, string>();
  const declared = new Set<string>();
  for (const item of items) {
    for (const id of [...item.api, ...item.hooks]) usage[id] = [];
    for (const id of item.owns) owners.set(id, item.ownFiles);
  }

  let entryImports = 0;
  for (const [path, text] of Object.entries(files)) {
    const special = path.startsWith("src/dev/") ? "Development" : path.startsWith("src/dashboard/") ? "Dashboard" : undefined;
    const system = inDesignSystem(path);
    if (system && !included.has(path)) continue;
    const local = new Set<string>();
    const seen = new Set<string>();
    const localItems = items.filter(item => item.ownFiles.includes(path));
    const component = localItems.flatMap(item => item.api).find(id => id.startsWith("<"));
    const identifiers = new Set(localItems.flatMap(item => [...item.api, ...item.hooks, ...item.owns]));
    function record(name: string, kind: UseKind, via?: string) {
      const owner = owners.get(name) ?? owners.get(classRoot(name));
      if (owner && !special && !owner.includes(path) && !seen.has(name)) {
        advise(path + " uses internal " + name + " from " + owner[0] + ".");
        seen.add(name);
      }
      const id = tokenName(name);
      if (!usage[id]) return;
      if (identifiers.has(id) && kind !== "Public") return;
      const actual = special ?? (system ? "System" : kind);
      const key = [id, actual, via].join(":");
      if (seen.has(key)) return;
      seen.add(key);
      usage[id].push({ path, kind: actual, via });
    }

    const sheet = styles.get(path);
    if (!path.endsWith(".css")) {
      const markup = readMarkup(path, text, (id, kind) => record(id, kind, component));
      if (path === "src/main.tsx") entryImports = markup.imports;
      for (const name of markup.definitions) local.add(name);
    }
    sheet?.walkRules(rule => {
      for (const id of classesIn(rule.selector)) {
        local.add(id);
        record(id, "Selector");
      }
    });
    sheet?.walkDecls(declaration => {
      const { prop, value, parent } = declaration;
      const selector = parent?.type === "rule" ? parent.selector : "";
      const role = component ?? classesIn(selector).find(id => system && usage[id]);
      if (prop.startsWith("--")) {
        local.add(prop);
        record(prop, "Customisation", role);
      }
      for (const [, name, end] of propertiesIn(value)) {
        if (end === ")" && !special) required.set(name, path);
        // The colour declaration consumes its own channel token. Only other reads indicate use.
        if (prop !== tokenName(name)) record(name, "Public", role);
      }
      if (!special && !path.endsWith("/palette.css") && /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*[\d.]/i.test(value)) {
        advise(path + " uses a local colour in " + prop + ". Check contrast on its intended surface.");
      }
      if (!special && /:focus(?:-visible)?\b/.test(selector)
          && prop === "outline" && /^(0|none)$/.test(value)) {
        advise(path + " removes the focus outline on " + selector + ". Check keyboard and forced-colour focus.");
      }
    });
    definitions.set(path, local);
    if (!special) for (const name of local) {
      if (name.startsWith("--")) declared.add(name);
      if (system && !name.startsWith("<") && !identifiers.has(tokenName(name))
        && !identifiers.has(classRoot(name)) && !usage[name] && name !== ".site-shell") {
        advise(path + " has an undocumented name " + name + ".");
      }
    }
  }
  if (entryImports !== 1) error("src/main.tsx should import ./design-system/index.css once.");
  for (const [name, path] of required) {
    if (!declared.has(name)) error(path + " requires " + name + " but no public declaration was found.");
  }
  for (const item of items) {
    if (!item.api.length || !item.summary) advise(item.name + " needs a public identifier and description.");
    for (const id of item.api) {
      if (!item.ownFiles.some(path => definitions.get(path)?.has(id))) advise(item.name + " has no definition for " + id + ".");
      if (!usage[id].some(use => use.kind === "Public" || use.kind === "System")) {
        advise("No direct public or shared use found for " + id + ".");
      }
    }
  }
  return { topics, usage, diagnostics: [...new Map(diagnostics.map(note => [note.message, note])).values()] };
}
