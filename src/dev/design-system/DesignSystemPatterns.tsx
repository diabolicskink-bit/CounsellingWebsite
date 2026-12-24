import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import Container from "../../components/Container";
import DesignSystemSpecimen from "./DesignSystemSpecimen";
import DesignSystemWorkspace from "./DesignSystemWorkspace";

export default function DesignSystemPatterns() {
  return (
    <DesignSystemWorkspace
      description="Repeated semantic arrangements that coordinate supported materials without imposing a page template."
      section="patterns"
      title="Patterns"
    >
      <section
        className="system-workspace__supported"
        id="patterns"
        aria-labelledby="patterns-heading"
        data-supported-specimen-count="5"
      >
        <div className="system-workspace__section-heading">
          <p>Supported pattern</p>
          <h2 id="patterns-heading">Patterns</h2>
        </div>

        <DesignSystemSpecimen
          consumers={[
            "Home, Working with Joel, and Inclusion heroes",
            "Specialist counselling heroes and Crisis Support",
            "Articles index, article heroes, and development heroes",
          ]}
          identifier=".site-hero, .site-hero__eyebrow, .site-hero__statement"
          recordPath="docs/design-system/PATTERNS.md"
          role="Established hero frame, opening type roles, spacing, and dark-surface foreground roles; statement scale, layout, actions, supporting-content structure, and responsive composition remain consumer-owned."
          title="Shared hero structure"
        >
          <section className="site-hero site-hero-surface system-hero-frame-pattern">
            <Container>
              <p className="site-hero__eyebrow">Shared opening role</p>
              <p className="site-hero__statement">A consistent frame that still follows the page.</p>
            </Container>
          </section>
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Home, Working with Joel, and Inclusion heroes",
            "Kink and BDSM, ENM and polyamory, and LGBTQIA+ heroes",
            "Articles index, article heroes, Crisis Support, and Contact opening",
          ]}
          identifier=".site-hero-surface"
          recordPath="docs/design-system/PATTERNS.md"
          role="Shared dark-green hero surface with one restrained sage highlight and a quiet lower boundary; hero content and composition remain consumer-owned."
          title="Shared hero surface"
        >
          <section className="site-hero-surface system-hero-surface-pattern">
            <div className="system-hero-surface-pattern__inner">
              <p>Shared public surface</p>
              <h4>One surface. Content-shaped heroes.</h4>
              <p>
                The shared layer owns the surface and boundary. Each route retains its own structure, copy, actions,
                and responsive composition.
              </p>
            </div>
          </section>
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Home About Vive with a link to Working with Joel",
            "Working with Joel introduction with a caption",
            "Kink and BDSM introduction and ENM and polyamory stance with compact portraits",
          ]}
          identifier=".site-portrait, .site-portrait--compact, .site-portrait__frame, .site-portrait__footer"
          recordPath="docs/design-system/PATTERNS.md"
          role="The standard frame can carry a caption or link. The compact frame has a narrower inset and no inner shadow. Each page chooses its crop and placement."
          title="Framed portraits"
        >
          <div className="system-portrait-pattern">
            <figure className="site-portrait system-portrait-pattern__standard">
              <div className="site-portrait__frame">
                <img src="/joel-griffiths-homepage-portrait.jpg" alt="Joel Griffiths" width="744" height="1122" loading="lazy" />
              </div>
              <Link className="site-portrait__footer system-portrait-pattern__link" to={publicRoutePaths.workingWithJoel}>
                Working with Joel
              </Link>
            </figure>
            <figure className="site-portrait site-portrait--compact system-portrait-pattern__compact">
              <div className="site-portrait__frame">
                <img src="/joel-griffiths-enm-polyamory-portrait.jpg" alt="Joel Griffiths" width="600" height="690" loading="lazy" />
              </div>
            </figure>
          </div>
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Home About Vive, Working with Joel introduction and Inclusion chapters",
            "Contact enquiry task, Crisis Support national services and Privacy Policy document body",
            "Kink and BDSM introduction and situations, ENM and polyamory arrangements and questions, and LGBTQIA+ recognition",
          ]}
          identifier=".site-section-warm"
          recordPath="docs/design-system/PATTERNS.md"
          role="Flat warm paper with 60px of vertical padding and a lower rule. Narrow layouts can reduce the padding or move it inside the section."
          title="Warm editorial section"
        >
          <section className="site-section-warm system-section-pattern">
            <EditorialSectionContent />
          </section>
        </DesignSystemSpecimen>

        <DesignSystemSpecimen
          consumers={[
            "Kink and BDSM regular therapy and questions",
            "ENM and polyamory stance",
            "LGBTQIA+ assumptions",
          ]}
          identifier=".site-section-sage"
          recordPath="docs/design-system/PATTERNS.md"
          role="Pale sage with a soft chalk highlight, 60px of vertical padding and a lower rule. Narrow layouts can reduce the padding."
          title="Sage editorial section"
        >
          <section className="site-section-sage system-section-pattern">
            <EditorialSectionContent />
          </section>
        </DesignSystemSpecimen>
      </section>
    </DesignSystemWorkspace>
  );
}

function EditorialSectionContent() {
  return (
    <div className="system-section-pattern__inner">
      <p>Shared public pattern</p>
      <h4>Editorial section</h4>
      <p>
        Warm and sage sections share the same spacing and lower rule. Each page chooses the layout,
        typography and content inside the section.
      </p>
    </div>
  );
}
