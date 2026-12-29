import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import catalogue from "virtual:design-system";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { articleMetadata, getArticlePath } from "../../content/articles/manifest";
import Container from "../../design-system/components/Container";
import { ColourExample, colourTokens, contrastNotes, contrastPairs, PaletteStrip, useResolvedColours, type Colours } from "./colours";
import { examples, interactiveExampleKeys } from "./examples";
import { areaOf, itemKind, usesOf, type DesignItem, type DesignTopic } from "./registry";
import { implementation, Snippet } from "./Snippet";
import "./design-system.css";

const { topics, usage, diagnostics } = catalogue;
const groups = ["Foundations", "Patterns", "Components"] as const;
const items = topics.flatMap(topic => topic.items);
const isPalette = (topic: DesignTopic) => topic.files[0].endsWith("/palette.css");
const palette = topics.find(isPalette)?.items ?? [];
const tokens = colourTokens(palette);
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const topicAnchor = (topic: DesignTopic) => "topic-" + slug(topic.name);
const itemAnchor = (item: DesignItem) => "item-" + slug(item.name);
const itemByIdentifier = new Map(items.flatMap(item => item.api.map(id => [id, item] as const)));

const exampleNotes = [
  ...[...Object.keys(examples), ...Object.keys(contrastPairs)]
    .filter(id => itemByIdentifier.get(id)?.api[0] !== id)
    .map(id => "No matching example key for " + id + "."),
  ...tokens.filter(token => !palette.some(item => item.api.includes(token)))
    .map(token => token + " is missing from the palette."),
];

function Diagnostics({ colours }: { colours: Colours }) {
  const errors = diagnostics.filter(diagnostic => diagnostic.level === "error");
  const notes = diagnostics.filter(diagnostic => diagnostic.level === "advice");
  const contrasts = contrastNotes(colours);
  return (
    <section className="ds-topic ds-diagnostics" id="diagnostics" aria-labelledby="ds-checks">
      <h2 id="ds-checks" className="ds-topic__title">Diagnostics</h2>
      <p>Only broken imports, invalid CSS and unresolved required properties block the design check.</p>
      <h3>Source checks · {errors.length} errors</h3>
      {errors.length > 0 && <ul>{errors.map(({ message }) => <li key={message}>{message}</li>)}</ul>}
      <h3>Maintenance · {notes.length + exampleNotes.length} notes</h3>
      <p>Usage is estimated from source. Dynamically constructed names and runtime styles may be absent.</p>
      <ul>{[...notes.map(note => note.message), ...exampleNotes].map(message => <li key={message}>{message}</li>)}</ul>
      <h3>Contrast · {contrasts.length} to review</h3>
      <p>Selected flat colour pairs use 4.5:1 for text and 3:1 for boundaries. Check gradients, images, keyboard focus and forced colours on the page.</p>
      <ul>{contrasts.map(message => <li key={message}>{message}</li>)}</ul>
    </section>
  );
}

const pageRoutes: Record<string, string> = {
  Home: publicRoutePaths.home,
  Contact: publicRoutePaths.contact,
  Articles: publicRoutePaths.articles,
  ArticlePage: articleMetadata.length ? getArticlePath(articleMetadata[0].slug) : publicRoutePaths.articles,
  "Working with Joel": publicRoutePaths.workingWithJoel,
  "Privacy Policy": publicRoutePaths.privacyPolicy,
  "Crisis Support": publicRoutePaths.crisisSupport,
  KinkBdsmCounselling: publicRoutePaths.kinkBdsm,
  "kink-bdsm": publicRoutePaths.kinkBdsm,
  EnmPolyamoryCounselling: publicRoutePaths.enmPolyamory,
  "enm-polyamory": publicRoutePaths.enmPolyamory,
  LgbtqiaCounselling: publicRoutePaths.lgbtqia,
  lgbtqia: publicRoutePaths.lgbtqia,
  InclusivePractice: publicRoutePaths.inclusion,
  "inclusive-practice": publicRoutePaths.inclusion,
};

function SourceFile({ path }: { path: string }) {
  const file = path.split("/").at(-1)!;
  const href = pageRoutes[file.split(".")[0]] ?? pageRoutes[areaOf(path)];
  return href
    ? <Link className="site-text-link" title={path} to={href}>{file}</Link>
    : <span title={path}>{file}</span>;
}

function Usage({ item }: { item: DesignItem }) {
  return (
    <details className="ds-usage">
      <summary>Usage and source</summary>
      <p>Defined in {item.ownFiles.map(path => <code key={path}>{path}</code>)}</p>
      {[...item.api, ...item.hooks].map(id => {
        const { uses, through } = usesOf(usage, id);
        return (
          <div key={id}>
            <strong>{id}</strong>
            {uses.length === 0 && <p>No references found.</p>}
            <ul>
              {uses.map(({ path, kind, via }) => (
                <li key={kind + path + via}>
                  <span>{kind}</span> <SourceFile path={path} /> {via && <code>{via}</code>}
                </li>
              ))}
              {[...through].map(([role, paths]) => (
                <li key={role}>
                  <span>Through {role}</span>
                  {[...paths].map(path => <SourceFile path={path} key={path} />)}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </details>
  );
}

function Item({ item, colours, clearSearch, topicName }: {
  item: DesignItem;
  colours: Colours | null;
  clearSearch: () => void;
  topicName: string;
}) {
  const Heading = item.name === topicName ? "h2" : "h3";
  const id = item.api[0];
  const code = interactiveExampleKeys.has(id) ? "" : implementation(item.api);
  const example = colours ? <ColourExample colours={colours} item={item} /> : examples[id]?.(item);
  const related = new Set([...item.api, ...item.hooks].flatMap(identifier =>
    (usage[identifier] ?? []).flatMap(({ via }) => {
      const other = via && itemByIdentifier.get(via);
      return other && other !== item ? [other] : [];
    }),
  ));
  return (
    <article id={itemAnchor(item)} className={colours ? "ds-item ds-item--colour" : "ds-item"}>
      <div className="ds-item__text">
        <header className="ds-item__header">
          <Heading><a href={"#" + itemAnchor(item)}>{item.name}</a></Heading>
          <span className="ds-item__kind">{interactiveExampleKeys.has(id) ? "Interactive" : itemKind(item)}</span>
        </header>
        <div className="ds-item__summary"><ReactMarkdown>{item.summary}</ReactMarkdown></div>
        <ul className="ds-item__api" aria-label="Public identifiers">
          {item.api.map(identifier => <li key={identifier}><code>{identifier}</code></li>)}
        </ul>
        {item.details.length > 0 && <div className="ds-item__details"><ReactMarkdown>{item.details.join("\n\n")}</ReactMarkdown></div>}
        {item.hooks.length > 0 && (
          <p className="ds-item__hooks">Hooks {item.hooks.map(hook => <code key={hook}>{hook}</code>)}</p>
        )}
        {related.size > 0 && (
          <p className="ds-item__hooks">Related
            {[...related].map(other => <a key={other.name} className="site-text-link" onClick={clearSearch} href={"#" + itemAnchor(other)}>{other.name}</a>)}
          </p>
        )}
        <Usage item={item} />
        {code && <Snippet code={code} />}
      </div>
      {example && <div className="ds-item__example">{example}</div>}
    </article>
  );
}

const compositions = [
  [publicRoutePaths.home, "Home", "Hero actions, linked portrait and nested cards"],
  [publicRoutePaths.workingWithJoel, "Working with Joel", "Grid hero, framed portrait and light panel"],
  [publicRoutePaths.kinkBdsm, "Specialist pages", "Shared opening, reading columns and questions"],
  [publicRoutePaths.contact, "Contact", "Form controls, labels and fee details"],
];

export default function DesignSystem() {
  useDocumentMetadata("Design system | Vive Counselling", "Development reference for shared styles and components.");
  const colours = useResolvedColours(tokens);
  const [query, setQuery] = useState("");
  const clearSearch = () => setQuery("");
  const search = query.trim().toLowerCase();
  const results = topics.map(topic => ({
    ...topic,
    items: topic.items.filter(item =>
      [topic.group, topic.name, item.name, item.summary, ...item.details, ...item.api, ...item.hooks, ...item.ownFiles]
        .some(value => value.toLowerCase().includes(search))),
  })).filter(topic => topic.items.length);
  const count = results.reduce((total, topic) => total + topic.items.length, 0);

  return (
    <main className="ds">
      <header className="ds-cover site-hero-surface" id="overview">
        <Container className="ds-cover__layout">
          <div className="ds-cover__title">
            <p className="ds-eyebrow">Vive / Development</p>
            <h1>Design system</h1>
            <p>Explore {items.length} shared items. Try a different composition, copy the code or follow a style back to the pages that use it.</p>
          </div>
          <div className="ds-search">
            <label htmlFor="ds-filter">Find a pattern, component or token</label>
            <div>
              <Search size={20} aria-hidden />
              <input id="ds-filter" type="search" placeholder="Try hero, focus or --ink" value={query} onChange={event => setQuery(event.target.value)} />
            </div>
            <span role="status">{search && `${count} match${count === 1 ? "" : "es"}`}</span>
          </div>
        </Container>
      </header>
      <Container className="ds-layout">
        <nav className="ds-nav" aria-label="Design system">
          <a href="#overview" onClick={clearSearch}>{search ? "Clear search" : "Overview"}</a>
          {groups.map(group => {
            const matches = results.filter(topic => topic.group === group);
            return matches.length > 0 && (
              <div key={group}>
                <h2 className="ds-eyebrow">{group}</h2>
                {matches.map(topic => (
                  <a key={topic.name} href={"#" + topicAnchor(topic)}>{topic.name}<span>{topic.items.length}</span></a>
                ))}
              </div>
            );
          })}
          <a href="#compositions">Compositions</a>
          <a href="#diagnostics">Diagnostics<span>{diagnostics.filter(d => d.level === "error").length || ""}</span></a>
        </nav>
        <div className="ds-topics">
          {!count && <p>No shared items match this search. <button onClick={clearSearch}>Show everything</button></p>}
          {results.map(topic => (
            <section key={topic.name} className="ds-topic" id={topicAnchor(topic)} aria-label={topic.name}>
              {topic.items[0].name !== topic.name && <h2 className="ds-topic__title">{topic.name}</h2>}
              {isPalette(topic) && <PaletteStrip items={topic.items} anchor={itemAnchor} />}
              {topic.items.map(item => (
                <Item key={item.name} item={item} topicName={topic.name} colours={isPalette(topic) ? colours : null} clearSearch={clearSearch} />
              ))}
            </section>
          ))}
          <section id="compositions" className="ds-topic" aria-labelledby="ds-compositions">
            <h2 id="ds-compositions" className="ds-topic__title">Compositions</h2>
            {compositions.map(([path, title, description]) => (
              <Link key={path} to={path} className="ds-composition">
                <strong>{title}</strong><span>{description}</span><ArrowUpRight aria-hidden />
              </Link>
            ))}
          </section>
          <Diagnostics colours={colours} />
        </div>
      </Container>
    </main>
  );
}
