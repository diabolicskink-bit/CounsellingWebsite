import ReactMarkdown from "react-markdown";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import Container from "../../design-system/Container";
import { ColourExample, colourTokens, contrastPairs, PaletteStrip, useResolvedColours, type Colours } from "./colours";
import { examples } from "./examples";
import type { Rule } from "./checks";
import { groupByArea, itemKind, type DesignItem, type DesignTopic } from "./registry";
import { designSystem, problems, usageByItem } from "./registrySource";
import "./design-system.css";

const isPalette = (topic: DesignTopic) => topic.files[0].endsWith("/palette.css");
const paletteItems = designSystem.topics.filter(isPalette).flatMap(topic => topic.items);
const tokens = colourTokens(paletteItems);

/** `page` covers this page's own examples; the other rules come from the design-system checks. */
type PageProblem = { rule: Rule | "page"; message: string };

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const topicAnchor = (topic: DesignTopic) => `topic-${slug(topic.name)}`;
const itemAnchor = (item: DesignItem) => `item-${slug(item.name)}`;
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

// Examples are looked up by an item's first identifier, so any other key would never be shown. An unknown colour
// would be shown wrongly: the browser falls back to the inherited text colour.
const firstIdentifiers = new Set(designSystem.items.map(item => item.api[0]));
const paletteTokens = new Set(paletteItems.flatMap(item => item.api));
const pageProblems: PageProblem[] = [
  ...problems,
  ...[...Object.keys(examples), ...Object.keys(contrastPairs)]
    .filter(identifier => !firstIdentifiers.has(identifier))
    .map(identifier => ({ rule: "page" as const, message: `There is an example for ${identifier}, which no item starts with.` })),
  ...tokens
    .filter(token => !paletteTokens.has(token))
    .map(token => ({ rule: "page" as const, message: `A colour example uses ${token}, which is not in the palette.` })),
];

const ruleNames: Record<PageProblem["rule"], string> = {
  structure: "Files",
  documented: "Documentation",
  exists: "Missing from the code",
  used: "Not used on the site",
  covered: "Undocumented CSS",
  owned: "Internal name used by a page",
  palette: "Colour outside the palette",
  type: "Type outside the scale",
  motion: "Own hover timing",
  link: "Own underline",
  focus: "Own focus outline",
  page: "This page",
};

const guarantees = [
  "Every item is documented in its source and used on the public site.",
  "All CSS in the design system belongs to an item.",
  "Public pages use palette colours only.",
  "Public type comes from the shared scale, or a size the page names.",
  "Public controls share one hover timing, underline style and focus ring.",
];

function Health() {
  return (
    <aside className="ds-health" data-healthy={!pageProblems.length || undefined} aria-labelledby="ds-health-title">
      <p id="ds-health-title" className="ds-eyebrow">
        {pageProblems.length ? plural(pageProblems.length, "problem") : "All checks pass"}
      </p>
      {pageProblems.length ? (
        <ul>
          {pageProblems.map(({ rule, message }) => (
            <li key={rule + message}><strong>{ruleNames[rule]}</strong> {message}</li>
          ))}
        </ul>
      ) : (
        <ul>{guarantees.map(line => <li key={line}>{line}</li>)}</ul>
      )}
    </aside>
  );
}

function Usage({ item }: { item: DesignItem }) {
  const usage = usageByItem.get(item) ?? [];
  const files = new Set(usage.flatMap(({ production }) => production));
  return (
    <details className="ds-usage">
      <summary>{`Used in ${plural(files.size, "file")}`}</summary>
      {usage.map(({ identifier, production, development }) => (
        <div key={identifier}>
          {usage.length > 1 ? <code>{identifier}</code> : null}
          <ul>
            {groupByArea(production).map(({ area, names }) => (
              <li key={area}><strong>{area}</strong> {names.join(", ")}</li>
            ))}
            {production.length ? null : <li>Not used on the site.</li>}
          </ul>
          {development.length ? <p>{`Also ${plural(development.length, "development file")}.`}</p> : null}
        </div>
      ))}
    </details>
  );
}

/** `titled` is false when the topic heading already names the item, as for a component. */
function Item({ item, colours, titled }: { item: DesignItem; colours: Colours | null; titled: boolean }) {
  const example = colours ? <ColourExample colours={colours} item={item} /> : examples[item.api[0]]?.(item);
  return (
    <article id={itemAnchor(item)} className={`ds-item${colours ? " ds-item--colour" : ""}`}>
      <div className="ds-item__text">
        <header className="ds-item__header">
          {titled ? <h3>{item.name}</h3> : null}
          <span className="ds-item__kind">{itemKind(item)}</span>
        </header>
        <ul className="ds-item__api" aria-label="Use">
          {item.api.map(identifier => <li key={identifier}><code>{identifier}</code></li>)}
        </ul>
        <div className="ds-item__summary"><ReactMarkdown>{item.summary}</ReactMarkdown></div>
        {item.details.length ? (
          <div className="ds-item__details"><ReactMarkdown>{item.details.join("\n\n")}</ReactMarkdown></div>
        ) : null}
        {item.hooks.length ? (
          <p className="ds-item__hooks">
            Pages can set or read {item.hooks.map(hook => <code key={hook}>{hook}</code>)}
          </p>
        ) : null}
        <footer className="ds-item__footer">
          <Usage item={item} />
          <span>{item.ownFiles.map(path => path.split("/").at(-1)).join(" + ")}</span>
        </footer>
      </div>
      {example ? <div className="ds-item__example">{example}</div> : null}
    </article>
  );
}

/**
 * The design system as it stands in src/design-system/, for the owner to read: every item, its rules, a live
 * example rendered with the production code, where it is used, and the result of the same checks the tests run.
 */
export default function DesignSystem() {
  useDocumentMetadata(
    "Design system | Vive Counselling",
    "Development-only view of the design system, read live from its source.",
  );
  const colours = useResolvedColours(tokens);
  const { topics, items } = designSystem;

  return (
    <main className="ds">
      <header className="ds-cover site-hero-surface">
        <Container className="ds-cover__layout">
          <div className="ds-cover__title">
            <p className="ds-eyebrow">Development workspace</p>
            <h1>Design system</h1>
            <p>
              What public pages share: the palette, type, sections, heroes, portraits, links, buttons and components.
              Each page keeps its own layout. This page reads the code directly, so it always shows the system as it is.
            </p>
            <p className="ds-cover__count">{`${plural(items.length, "item")} in ${plural(topics.length, "topic")}`}</p>
          </div>
          <Health />
        </Container>
      </header>

      <Container className="ds-layout">
        <nav className="ds-nav" aria-label="Topics">
          {topics.map(topic => (
            <a key={topic.name} href={`#${topicAnchor(topic)}`}>{topic.name}<span>{topic.items.length}</span></a>
          ))}
        </nav>

        <div className="ds-topics">
          {topics.map(topic => (
            <section key={topic.name} className="ds-topic" aria-labelledby={topicAnchor(topic)}>
              <h2 id={topicAnchor(topic)} className="ds-topic__title">{topic.name}</h2>
              {isPalette(topic) ? <PaletteStrip items={topic.items} anchor={itemAnchor} /> : null}
              {topic.items.map(item => (
                <Item
                  key={item.name}
                  item={item}
                  colours={isPalette(topic) ? colours : null}
                  titled={item.name !== topic.name}
                />
              ))}
            </section>
          ))}
        </div>
      </Container>
    </main>
  );
}
