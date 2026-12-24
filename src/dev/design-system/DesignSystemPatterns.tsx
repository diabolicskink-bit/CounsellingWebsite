import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import Container from "../../components/Container";
import CataloguePage, { type Specimens } from "./CataloguePage";
import DesignSystemSpecimen from "./DesignSystemSpecimen";

function EditorialSectionContent() {
  return (
    <div className="system-section-pattern__inner">
      <p>Shared public pattern</p>
      <h4>Editorial section</h4>
      <p>The page chooses the layout, typography and content inside the section.</p>
    </div>
  );
}

const specimens: Specimens = {
  ".site-hero": record => (
    <DesignSystemSpecimen record={record}>
      <section className="site-hero site-hero-surface system-hero-frame-pattern">
        <Container>
          <p className="site-hero__eyebrow">Shared opening role</p>
          <p className="site-hero__statement">A consistent frame that still follows the page.</p>
        </Container>
      </section>
    </DesignSystemSpecimen>
  ),
  ".site-hero-surface": record => (
    <DesignSystemSpecimen record={record}>
      <section className="site-hero-surface system-hero-surface-pattern">
        <div className="system-hero-surface-pattern__inner">
          <p>Shared public surface</p>
          <h4>One surface. Content-shaped heroes.</h4>
          <p>Each page keeps its own structure, copy, actions and responsive composition.</p>
        </div>
      </section>
    </DesignSystemSpecimen>
  ),
  ".site-portrait": record => (
    <DesignSystemSpecimen record={record} caption="The standard frame with a link footer, beside the compact frame.">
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
  ),
  ".site-section-warm": record => (
    <DesignSystemSpecimen record={record}>
      <section className="site-section-warm system-section-pattern">
        <EditorialSectionContent />
      </section>
    </DesignSystemSpecimen>
  ),
  ".site-section-sage": record => (
    <DesignSystemSpecimen record={record}>
      <section className="site-section-sage system-section-pattern">
        <EditorialSectionContent />
      </section>
    </DesignSystemSpecimen>
  ),
};

export default function DesignSystemPatterns() {
  return (
    <CataloguePage
      name="patterns"
      title="Patterns"
      description="Repeated arrangements that coordinate supported materials without imposing a page template, read from the patterns catalogue."
      specimens={specimens}
    />
  );
}
