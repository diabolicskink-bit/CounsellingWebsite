import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import { articleMetadata } from "../../content/articles/manifest";
import ArticleHero from "../../design-system/ArticleHero";
import ContactInvitation from "../../design-system/ContactInvitation";
import Container from "../../design-system/Container";

/** Reads a computed value once the example has rendered, and again when the window is resized. */
function useComputed<Element extends HTMLElement, Value>(read: (element: Element) => Value) {
  const ref = useRef<Element>(null);
  const [value, setValue] = useState<Value | null>(null);
  const reader = useRef(read);

  useEffect(() => {
    const update = () => ref.current && setValue(reader.current(ref.current));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return { ref, value };
}

function TypeSample({ className, as: Element = "p", children }: { className: string; as?: "p" | "h4"; children: ReactNode }) {
  const { ref, value: facts } = useComputed<HTMLParagraphElement & HTMLHeadingElement, [string, string][]>(element => {
    const style = getComputedStyle(element);
    return [
      ["Family", style.fontFamily.split(",")[0].replace(/["']/g, "")],
      ["Size", style.fontSize],
      ["Weight", style.fontWeight],
      ["Leading", style.lineHeight],
      ["Tracking", style.letterSpacing],
    ];
  });

  return (
    <figure className="ds-type">
      <Element ref={ref} className={className}>{children}</Element>
      <figcaption>
        <code>{`.${className.split(" ").at(-1)}`}</code>
        <dl aria-label="Computed at this width">
          {facts?.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </figcaption>
    </figure>
  );
}

function AnchorExample() {
  const { ref, value: offset } = useComputed<HTMLDivElement, string>(element => getComputedStyle(element).scrollMarginTop);

  return (
    <div ref={ref} className="ds-anchor" style={{ scrollMarginTop: "var(--site-anchor-offset)" }} aria-hidden="true">
      <span className="ds-anchor__header">Sticky header</span>
      <span className="ds-anchor__gap">{offset ?? "—"}</span>
      <span className="ds-anchor__target">Linked heading lands here</span>
    </div>
  );
}

function SectionContent({ name }: { name: string }) {
  return (
    <Container className="ds-section__content">
      <p className="ds-section__label">{name}</p>
      <h4 className="site-section-title">A section the page lays out</h4>
      <p className="site-reading">The section gives the material and the space around it; everything inside belongs to the page.</p>
    </Container>
  );
}

/** Live examples rendered with the real production styles and components, keyed by an item's first identifier. */
export const examples: Readonly<Record<string, () => ReactNode>> = {
  "--site-anchor-offset": () => <AnchorExample />,
  "--site-focus-colour": () => (
    <>
      <div className="ds-focus">
        <div className="ds-focus__panel"><button type="button">On a light surface</button></div>
        <div className="ds-focus__panel site-hero-surface"><button type="button">On a dark surface</button></div>
      </div>
      <p className="ds-caption">Press Tab to move onto these buttons. The dark panel is the hero surface, which switches the ring colour.</p>
    </>
  ),
  ".site-reading": () => (
    <div className="ds-types">
      <TypeSample className="site-reading site-reading--lead">
        I’m Joel Griffiths. I offer online counselling to individuals and couples across Australia.
      </TypeSample>
      <TypeSample className="site-reading">
        Counselling can help you make sense of what is happening and look at what might need to change.
      </TypeSample>
    </div>
  ),
  ".site-section-title": () => (
    <div className="ds-types"><TypeSample as="h4" className="site-section-title">What you can bring</TypeSample></div>
  ),
  ".site-section-warm": () => (
    <div className="ds-sections">
      <section className="site-section-warm ds-section"><SectionContent name=".site-section-warm" /></section>
      <section className="site-section-sage ds-section"><SectionContent name=".site-section-sage" /></section>
    </div>
  ),
  ".site-hero": () => (
    <section className="site-hero site-hero-surface">
      <Container>
        <p className="site-hero__eyebrow">Eyebrow</p>
        <p className="site-hero__statement">A statement that <em>opens</em> the page.</p>
        <p className="ds-hero__supporting">Below the statement, each page arranges its own content, actions and media.</p>
      </Container>
    </section>
  ),
  ".site-hero-surface": () => (
    <div className="site-hero-surface ds-surface"><p>The dark cedar material behind every hero.</p></div>
  ),
  ".site-portrait": () => (
    <div className="ds-portraits">
      <figure className="site-portrait ds-portraits__standard">
        <div className="site-portrait__frame">
          <img src="/joel-griffiths-homepage-portrait.jpg" alt="Joel Griffiths" width="744" height="1122" loading="lazy" />
        </div>
        <Link className="site-portrait__footer ds-portraits__link" to={publicRoutePaths.workingWithJoel}>Working with Joel</Link>
      </figure>
      <figure className="site-portrait site-portrait--compact ds-portraits__compact">
        <div className="site-portrait__frame">
          <img src="/joel-griffiths-enm-polyamory-portrait.jpg" alt="Joel Griffiths" width="600" height="690" loading="lazy" />
        </div>
      </figure>
    </div>
  ),
  "<Container />": () => (
    <>
      <div className="ds-container"><Container className="ds-container__content">Content area</Container></div>
      <p className="ds-caption">The green bands either side are the gutters.</p>
    </>
  ),
  "<ArticleHero />": () => <ArticleHero article={articleMetadata[0]} />,
  "<ContactInvitation />": () => <ContactInvitation />,
};
