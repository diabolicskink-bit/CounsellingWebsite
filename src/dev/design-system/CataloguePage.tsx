import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cataloguePaths, recordKey, type CatalogueName, type CatalogueRecord } from "./catalogue";
import { catalogues } from "./catalogueSource";
import DesignSystemSpecimen, { documentHref, RecordMarkdown, recordAnchor } from "./DesignSystemSpecimen";
import DesignSystemWorkspace from "./DesignSystemWorkspace";

/** Renders one record, keyed by the record's first identifier. Records without one get the plain frame. */
export type Specimens = Readonly<Record<string, (record: CatalogueRecord) => ReactNode>>;

type Props = {
  name: CatalogueName;
  title: string;
  description: string;
  specimens: Specimens;
  /** Extra content after a section's introduction, keyed by the section title. */
  sectionExtras?: Readonly<Record<string, ReactNode>>;
};

function sectionAnchor(title: string) {
  return `section-${title.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}`;
}

/**
 * One catalogue page: every section and record in the catalogue, in its order. The page adds live
 * specimens only, so a new record appears here as soon as it is written.
 */
export default function CataloguePage({ name, title, description, specimens, sectionExtras = {} }: Props) {
  const catalogue = catalogues[name];
  const keys = new Set(catalogue.records.map(recordKey));
  const orphans = Object.keys(specimens).filter(key => !keys.has(key));

  return (
    <DesignSystemWorkspace description={description} section={name} title={title}>
      <section className="system-workspace__supported" aria-labelledby={`${name}-heading`}>
        <div className="system-workspace__section-heading">
          <p>{catalogue.title}</p>
          <h2 id={`${name}-heading`}>{title}</h2>
        </div>

        {orphans.length ? (
          <p className="system-workspace__warning" role="alert">
            {`Specimens without a catalogue record: ${orphans.join(", ")}. Remove them or restore the record.`}
          </p>
        ) : null}

        {catalogue.sections.length > 1 ? (
          <nav className="system-foundations__jump" aria-label={`${title} sections`}>
            {catalogue.sections.map(section => (
              <a key={section.title} href={`#${sectionAnchor(section.title)}`}>
                {section.title} <span>{section.records.length}</span>
              </a>
            ))}
          </nav>
        ) : null}

        {catalogue.sections.map(section => (
          <section key={section.title} className="system-foundation-group" aria-labelledby={sectionAnchor(section.title)}>
            <header className="system-foundation-group__heading">
              <h3 id={sectionAnchor(section.title)}>{section.title}</h3>
              <span>{`${section.records.length} ${section.records.length === 1 ? "record" : "records"}`}</span>
              <Link to={documentHref(cataloguePaths[name])}>Open the catalogue</Link>
            </header>
            {section.intro ? (
              <div className="system-foundation-group__intro"><RecordMarkdown>{section.intro}</RecordMarkdown></div>
            ) : null}
            {sectionExtras[section.title]}
            {section.records.map(record => (
              <div key={recordKey(record)} id={recordAnchor(record)} className="system-record">
                {specimens[recordKey(record)]?.(record) ?? <DesignSystemSpecimen record={record} />}
              </div>
            ))}
          </section>
        ))}
      </section>
    </DesignSystemWorkspace>
  );
}
