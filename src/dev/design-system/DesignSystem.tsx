import { Link } from "react-router-dom";
import { promotionSteps } from "./catalogueSource";
import { documentHref, RecordMarkdown } from "./DesignSystemSpecimen";
import DesignSystemWorkspace, { cataloguePages } from "./DesignSystemWorkspace";

export default function DesignSystem() {
  return (
    <DesignSystemWorkspace
      description="A concise index of deliberately supported production UI. Open a catalogue page to inspect its real source-backed specimens."
      section="overview"
      title="Design system"
    >
      <section className="system-workspace__overview" aria-labelledby="catalogue-pages-heading">
        <div className="system-workspace__section-heading">
          <p>Current-only catalogues</p>
          <h2 id="catalogue-pages-heading">Choose a catalogue</h2>
        </div>

        <ul className="system-workspace__catalogue-grid">
          {cataloguePages.map((page) => (
            <li key={page.path}>
              <Link to={page.path}>
                <span>{page.count} catalogue records</span>
                <h3>{page.label}</h3>
                <p>{page.description}</p>
                <strong>Open catalogue</strong>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="system-workspace__gate" aria-labelledby="promotion-gate-heading">
        <div className="system-workspace__section-heading">
          <p>Before an item appears here</p>
          <h2 id="promotion-gate-heading">The promotion gate</h2>
        </div>

        <ol>
          {promotionSteps.map((step, index) => (
            <li key={step}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <RecordMarkdown>{step}</RecordMarkdown>
              </div>
            </li>
          ))}
        </ol>
        <p className="system-workspace__gate-source">
          From the <Link to={documentHref("docs/guidance/DESIGN.md")}>design guidance</Link>.
        </p>
      </section>
    </DesignSystemWorkspace>
  );
}
