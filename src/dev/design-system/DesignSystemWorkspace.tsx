import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import components from "../../../docs/design-system/COMPONENTS.md?raw";
import foundations from "../../../docs/design-system/FOUNDATIONS.md?raw";
import patterns from "../../../docs/design-system/PATTERNS.md?raw";
import { devRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import Container from "../../components/Container";
import "./design-system-workspace.css";

type DesignSystemSection = "overview" | "foundations" | "components" | "patterns";

type Props = {
  children: ReactNode;
  description: string;
  section: DesignSystemSection;
  title: string;
};

// Each active record begins with a level-three identifier heading. Specimens are optional.
function countRecords(catalogue: string) {
  return catalogue.match(/^### `/gm)?.length ?? 0;
}

export const cataloguePages = [
  {
    count: countRecords(foundations),
    description: "Reading and heading styles, the site palette, anchor spacing and keyboard focus.",
    label: "Foundations",
    path: devRoutePaths.designSystemFoundations,
  },
  {
    count: countRecords(components),
    description: "Reusable React components, their props and the behaviour they provide.",
    label: "Components",
    path: devRoutePaths.designSystemComponents,
  },
  {
    count: countRecords(patterns),
    description: "Shared arrangements for heroes, editorial sections and portraits.",
    label: "Patterns",
    path: devRoutePaths.designSystemPatterns,
  },
] as const;

const recordCount = cataloguePages.reduce((total, page) => total + page.count, 0);

const authorityDocuments = [
  {
    label: "Design guidance",
    path: "docs/guidance/DESIGN.md",
    description: "Visual direction, reuse, shared contracts, and rendered-workspace rules.",
  },
  {
    label: "Foundations",
    path: "docs/design-system/FOUNDATIONS.md",
    description: "Current promoted foundation contracts.",
  },
  {
    label: "Components",
    path: "docs/design-system/COMPONENTS.md",
    description: "Current promoted React component contracts.",
  },
  {
    label: "Patterns",
    path: "docs/design-system/PATTERNS.md",
    description: "Current promoted semantic pattern contracts.",
  },
] as const;

function documentHref(path: string) {
  return `/documents?${new URLSearchParams({ doc: path }).toString()}`;
}

export default function DesignSystemWorkspace({ children, description, section, title }: Props) {
  useDocumentMetadata(
    section === "overview" ? "Design system | Vive Counselling" : `${title} | Design system | Vive Counselling`,
    `Development-only ${title.toLowerCase()} workspace for source-backed, supported design-system items.`,
  );

  return (
    <main
      className="system-workspace"
      data-design-system-section={section}
      data-design-system-workspace="source-backed"
    >
      <header className="system-workspace__cover site-hero-surface">
        <Container className="system-workspace__cover-layout">
          <div className="system-workspace__title">
            <p className="system-workspace__eyebrow">
              {section === "overview" ? "Development workspace" : "Design system"}
            </p>
            <h1>{title}</h1>
            <p className="system-workspace__lede">{description}</p>
          </div>

          <aside className="system-workspace__authority" aria-labelledby="authority-order-heading">
            <p id="authority-order-heading">Authority order</p>
            <ol>
              <li>
                <span>01</span>
                <strong>Item record decides reuse</strong>
              </li>
              <li>
                <span>02</span>
                <strong>Production source proves behaviour</strong>
              </li>
              <li>
                <span>03</span>
                <strong>Rendered specimen shows the result</strong>
              </li>
            </ol>
          </aside>
        </Container>
      </header>

      <section className="system-workspace__ledger" aria-label="Design-system workspace">
        <Container className="system-workspace__ledger-layout">
          <aside className="system-workspace__rail">
            <div className="system-workspace__state">
              <p>Current state</p>
              <strong>{recordCount} catalogue records</strong>
              <span>The written catalogues define supported uses. This workspace shows selected examples.</span>
            </div>

            <nav className="system-workspace__section-nav" aria-label="Design-system pages">
              <p>Workspace pages</p>
              <NavLink end to={devRoutePaths.designSystem}>
                <strong>Overview</strong>
                <span>{recordCount}</span>
              </NavLink>
              {cataloguePages.map((page) => (
                <NavLink key={page.path} to={page.path}>
                  <strong>{page.label}</strong>
                  <span>{String(page.count).padStart(2, "0")}</span>
                </NavLink>
              ))}
            </nav>

            <nav className="system-workspace__documents" aria-label="Design-system authority documents">
              <p>Written authority</p>
              {authorityDocuments.map((document) => (
                <Link key={document.path} to={documentHref(document.path)}>
                  <strong>{document.label}</strong>
                  <span>{document.description}</span>
                </Link>
              ))}
            </nav>
          </aside>

          <div className="system-workspace__working-field">{children}</div>
        </Container>
      </section>
    </main>
  );
}
