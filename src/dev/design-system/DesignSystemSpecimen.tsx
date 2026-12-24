import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";
import { cataloguePaths, groupByArea, recordKey, type CatalogueRecord } from "./catalogue";
import { usageOf } from "./catalogueSource";

export function documentHref(path: string) {
  return `/documents?${new URLSearchParams({ doc: path }).toString()}`;
}

export function recordAnchor(record: CatalogueRecord) {
  return `record-${recordKey(record).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}`;
}

/** Resolves a link written in a catalogue, relative to docs/design-system/. */
function resolveDocumentLink(href: string) {
  const [target] = href.split("#");
  if (!target.endsWith(".md")) return null;
  const parts = ["docs", "design-system"];
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Catalogue Markdown: links to other documents open in the Documents viewer; source paths stay as text. */
export function RecordMarkdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      components={{
        a({ href = "", children: label }) {
          const document = resolveDocumentLink(href);
          return document ? <Link to={documentHref(document)}>{label}</Link> : <>{label}</>;
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
}

export function RecordIdentity({ record }: { record: CatalogueRecord }) {
  return (
    <div className="system-specimen__identity">
      <span className="system-specimen__status">Supported</span>
      <code>{record.identifiers.join(", ")}</code>
    </div>
  );
}

function RecordUsage({ record }: { record: CatalogueRecord }) {
  const usage = usageOf(record);
  return (
    <div className="system-record__usage">
      <h4>Used in source</h4>
      {usage.map(({ identifier, production, development }) => (
        <div key={identifier}>
          {usage.length > 1 ? <code>{identifier}</code> : null}
          {production.length ? (
            <ul>
              {groupByArea(production).map(({ area, files }) => (
                <li key={area}><strong>{area}</strong> {files.join(", ")}</li>
              ))}
            </ul>
          ) : <p>No production use.</p>}
          {development.length ? <p>{`Also ${development.length} development ${development.length === 1 ? "file" : "files"}.`}</p> : null}
        </div>
      ))}
    </div>
  );
}

/** The rest of the record, read from its catalogue, with usage computed from the current source. */
export function RecordDetails({ record }: { record: CatalogueRecord }) {
  const files = new Set(usageOf(record).flatMap(usage => usage.production.map(use => use.path))).size;
  return (
    <details className="system-record__details">
      <summary>{`Boundary, implementation and usage · ${files} production ${files === 1 ? "file" : "files"}`}</summary>
      <dl>
        {(["Boundary", "Implementation", "Promoted"] as const).map(field => record.fields[field] ? (
          <div key={field}>
            <dt>{field}</dt>
            <dd><RecordMarkdown>{record.fields[field]}</RecordMarkdown></dd>
          </div>
        ) : null)}
      </dl>
      <RecordUsage record={record} />
      <Link to={documentHref(cataloguePaths[record.catalogue])}>Open the catalogue record</Link>
    </details>
  );
}

type Props = {
  record: CatalogueRecord;
  /** What the live example shows, when that is not obvious. It must not restate the contract. */
  caption?: ReactNode;
  children?: ReactNode;
};

/**
 * Development-only frame for a catalogue record: its contract and details come from the catalogue, and the
 * optional stage renders the real production implementation. The frame shows authority; it does not grant it.
 */
export default function DesignSystemSpecimen({ record, caption, children }: Props) {
  return (
    <article className="system-specimen" data-design-system-status="supported">
      <header className="system-specimen__header">
        <RecordIdentity record={record} />
        <div className="system-record__contract">
          <RecordMarkdown>{record.fields.Contract ?? ""}</RecordMarkdown>
        </div>
      </header>

      {children ? <div className="system-specimen__stage">{children}</div> : null}
      {caption ? <p className="system-specimen__caption">{caption}</p> : null}

      <footer className="system-specimen__evidence">
        <RecordDetails record={record} />
      </footer>
    </article>
  );
}
