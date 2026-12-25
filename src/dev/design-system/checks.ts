/** The rules `npm run check:design`, the Node tests and the /design-system page all enforce. */

import {
  componentName,
  designSystemIndex,
  escapeRegExp,
  findUsage,
  inDesignSystem,
  readDesignSystem,
  withoutComments,
  type DesignSystem,
  type SourceFiles,
} from "./registry.ts";

export type Rule = "structure" | "documented" | "exists" | "used" | "covered" | "owned" | "palette" | "focus";
export type Problem = { rule: Rule; message: string };

/** Problems with the design system and the rules it enforces across public CSS, or none. */
export function checkDesignSystem(files: SourceFiles): Problem[] {
  const system = readDesignSystem(files);
  const code = withoutComments(files);
  return [
    ...checkStructure(system, files),
    ...checkItems(system, code),
    ...checkCoverage(system, code),
    ...checkPublicCss(system, code),
  ];
}

/** Every file in the folder is reached from index.css, and every topic documents something. */
function checkStructure({ topics }: DesignSystem, files: SourceFiles) {
  const problems: Problem[] = [];
  const topicFiles = new Set(topics.flatMap(topic => topic.files));
  for (const path of Object.keys(files).filter(inDesignSystem)) {
    if (path !== designSystemIndex && !topicFiles.has(path)) {
      problems.push({ rule: "structure", message: `${path} is not imported by index.css or paired with a component.` });
    }
  }
  for (const path of topicFiles) {
    if (!(path in files)) problems.push({ rule: "structure", message: `${path} is imported but does not exist.` });
  }
  for (const topic of topics) {
    if (!topic.items.length) problems.push({ rule: "documented", message: `${topic.files[0]} has no @item comment.` });
  }
  return problems;
}

/** Each item is described, its identifiers are in its code, and its API is used. */
function checkItems({ items }: DesignSystem, code: SourceFiles) {
  const problems: Problem[] = [];
  for (const item of items) {
    if (!item.api.length) problems.push({ rule: "documented", message: `${item.name} lists no @api identifiers.` });
    if (!item.summary) problems.push({ rule: "documented", message: `${item.name} has no description.` });

    const ownCode = item.ownFiles.map(path => code[path] ?? "").join("\n");
    for (const identifier of [...item.api, ...item.hooks, ...item.owns]) {
      const component = componentName(identifier);
      const definition = component ? `function ${component}\\b` : `${escapeRegExp(identifier)}(?![\\w-])`;
      if (!new RegExp(definition).test(ownCode)) {
        problems.push({ rule: "exists", message: `${item.name}: ${identifier} is not in ${item.ownFiles.join(" or ")}.` });
      }
    }
    for (const { identifier, production } of findUsage(item, code)) {
      if (!production.length) problems.push({ rule: "used", message: `${item.name}: ${identifier} is not used in production.` });
    }
  }
  return problems;
}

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

/** Whether a listed identifier accounts for a name: itself, its BEM parts and modifiers, or its channel token. */
function covers(identifier: string, name: string) {
  return name === identifier
    || name.startsWith(`${identifier}__`)
    || name.startsWith(`${identifier}--`)
    || (identifier.startsWith("--") && name === `${identifier}-rgb`);
}

/** Every class and custom property the folder defines belongs to an item: public, a hook, or owned. */
function checkCoverage({ items }: DesignSystem, code: SourceFiles) {
  const listed = items.flatMap(item => [...item.api, ...item.hooks, ...item.owns]);
  const problems = new Map<string, Problem>();
  for (const [path, css] of Object.entries(code)) {
    if (!inDesignSystem(path) || !path.endsWith(".css")) continue;
    for (const { selector, declarations } of cssRules(css)) {
      // Classes in :where() are context from elsewhere, such as the site shell, not something the folder defines.
      const classes = selector.replace(/:where\([^)]*\)/g, "").match(/\.[_a-zA-Z][\w-]*/g) ?? [];
      const properties = declarations.map(({ property }) => property).filter(property => property.startsWith("--"));
      for (const name of [...classes, ...properties]) {
        if (listed.some(identifier => covers(identifier, name))) continue;
        const message = `${name} (${path}) is not part of any @item.`;
        problems.set(message, { rule: "covered", message });
      }
    }
  }
  return problems.values();
}

/** Stylesheets public pages load, as opposed to the dashboard and development routes. */
const isPublicCss = (path: string) => path === "src/styles.css" || /^src\/(pages|components|design-system)\/.*\.css$/.test(path);

const colourLiteral = /#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?|hwb|(?:ok)?(?:lab|lch))\(\s*[\d.]|(?<![\w-])(?:white|black)(?![\w-])/;

/** Public CSS takes colours from the palette and focus outlines from the ring, and leaves owned names alone. */
function checkPublicCss({ items }: DesignSystem, code: SourceFiles) {
  const problems: Problem[] = [];
  const owned = items.flatMap(item => item.owns.map(identifier => ({
    item,
    identifier,
    pattern: new RegExp(`${escapeRegExp(identifier)}(?:__|--|(?![\\w-]))`),
  })));

  for (const [path, css] of Object.entries(code)) {
    if (!isPublicCss(path)) continue;

    if (!inDesignSystem(path)) {
      for (const { item, identifier, pattern } of owned) {
        if (pattern.test(css)) problems.push({ rule: "owned", message: `${path} uses ${identifier}, which is internal to ${item.name}.` });
      }
    }

    for (const { selector, declarations } of cssRules(css)) {
      for (const { property, value } of declarations) {
        if (path !== "src/design-system/palette.css" && colourLiteral.test(value)) {
          problems.push({ rule: "palette", message: `${path}: \`${property}: ${value}\` uses a colour outside the palette.` });
        }
        const isFocusOutline = selector.includes(":focus-visible") && /^outline(-color)?$/.test(property);
        const usesRing = /var\(--site-focus-|^(none|0)$/.test(value);
        if (isFocusOutline && !usesRing) {
          problems.push({ rule: "focus", message: `${path}: \`${selector}\` draws its own focus outline; use the focus ring tokens.` });
        }
      }
    }
  }
  return problems;
}
