import ContactInvitation from "../../components/ContactInvitation";
import Container from "../../components/Container";
import DesignSystemSpecimen from "./DesignSystemSpecimen";
import ArticleHero from "../../pages/articles/ArticleHero";
import { articleMetadata } from "../../content/articles/manifest";
import DesignSystemWorkspace from "./DesignSystemWorkspace";

export default function DesignSystemComponents() {
  return (
    <DesignSystemWorkspace
      description="Current reusable React contracts, rendered from production source with their supported boundaries and verified consumers."
      section="components"
      title="Components"
    >
      <section
        className="system-workspace__supported"
        id="components"
        aria-labelledby="components-heading"
        data-supported-specimen-count="3"
      >
        <div className="system-workspace__section-heading">
          <p>Supported component</p>
          <h2 id="components-heading">Components</h2>
        </div>

        <DesignSystemSpecimen
          consumers={[
            "Shared header and footer",
            "Every public page, including Not Found",
            "Article heroes and closing contact invitations",
          ]}
          identifier="<Container />"
          recordPath="docs/design-system/COMPONENTS.md"
          role="Centres content up to 1180px wide. The green bands show the gutters, which narrow from 20px to 14px at viewport widths of 700px and below."
          title="Content width"
        >
          <div className="system-container-example">
            <Container className="system-container-example__content">Content area</Container>
          </div>
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Every manifest-backed article route",
            "Standard Markdown articles",
          ]}
          identifier="<ArticleHero />"
          recordPath="docs/design-system/COMPONENTS.md"
          role="Canonical article hero for orientation, classification, abstract, authorship, and publication dates; the article body remains separate."
          title="Article hero"
        >
          <ArticleHero article={articleMetadata[0]} />
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Home closing invitation",
            "Working with Joel closing invitation",
            "Kink and BDSM closing invitation",
            "ENM and polyamory closing invitation",
            "LGBTQIA+ closing invitation",
          ]}
          identifier="<ContactInvitation />"
          recordPath="docs/design-system/COMPONENTS.md"
          role="Canonical final invitation from a public content page into a consult, email, or practical Contact path; copy, fees, destinations, accessibility, and responsive presentation are component-owned."
          title="Contact invitation"
        >
          <ContactInvitation />
        </DesignSystemSpecimen>
      </section>
    </DesignSystemWorkspace>
  );
}
