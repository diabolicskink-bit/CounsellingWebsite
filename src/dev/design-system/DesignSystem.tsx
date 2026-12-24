import { Link } from "react-router-dom";
import DesignSystemWorkspace, { cataloguePages } from "./DesignSystemWorkspace";

const promotionGate = [
  {
    title: "Verify the repeated need",
    description: "Find the same semantic job in current production consumers, not merely similar declarations or shapes.",
  },
  {
    title: "Check the scope",
    description: "A page task can include a shared extraction it directly needs. Broader migrations and identity changes need explicit scope.",
  },
  {
    title: "Stabilise the contract",
    description: "Name the role and boundary, then cover responsive behaviour, accessibility, and interaction states.",
  },
  {
    title: "Migrate and record",
    description: "Move intended consumers to the elevated implementation and complete the source-backed item record.",
  },
  {
    title: "Show a useful example",
    description: "When a specimen will help maintenance, use the production component or its supported classes.",
  },
] as const;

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
          {promotionGate.map((step, index) => (
            <li key={step.title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </DesignSystemWorkspace>
  );
}
