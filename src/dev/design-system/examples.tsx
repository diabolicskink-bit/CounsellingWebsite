import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import { articleMetadata } from "../../content/articles/manifest";
import ArticleHero from "../../design-system/ArticleHero";
import ContactInvitation from "../../design-system/ContactInvitation";
import Container from "../../design-system/Container";
import type { DesignItem } from "./registry";

/** Reads a computed value once the example has rendered, and again when the window is resized. */
function useComputed<ElementType extends HTMLElement, Value>(read: (element: ElementType) => Value) {
  const ref = useRef<ElementType>(null);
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

type ScaleProperty = "fontFamily" | "fontSize" | "lineHeight" | "letterSpacing";

function ScaleRow({ token, property, sample }: { token: string; property: ScaleProperty; sample: string }) {
  const { ref, value } = useComputed<HTMLElement, string>(element => {
    const style = getComputedStyle(element);
    if (property === "fontSize") return `${Math.round(parseFloat(style.fontSize) * 10) / 10}px`;
    if (property === "fontFamily") return style.fontFamily.split(",")[0].replace(/["']/g, "");
    return style.getPropertyValue(token).trim();
  });

  return (
    <div>
      <dt><code>{token}</code> {value}</dt>
      <dd ref={ref} style={{ [property]: `var(${token})` }}>{sample}</dd>
    </div>
  );
}

/** One row for each of the item's tokens, set in that token and showing its value at this width. */
const scale = (property: ScaleProperty, sample: string, className = "") => ({ api }: DesignItem) => (
  <dl className={`ds-scale ${className}`.trim()}>
    {api.map(token => <ScaleRow key={token} property={property} sample={sample} token={token} />)}
  </dl>
);

function AnchorExample() {
  const { ref, value: offset } = useComputed<HTMLDivElement, string>(element => getComputedStyle(element).scrollMarginTop);

  return (
    <div ref={ref} className="ds-anchor" aria-hidden="true">
      <span className="ds-anchor__header">Sticky header</span>
      <span className="ds-anchor__offset">{offset ?? "—"}</span>
      <span className="ds-anchor__target">Linked heading lands here</span>
    </div>
  );
}

/** The same kind of content on a light panel and on the dark hero surface. */
function Surfaces({ light, dark = light }: { light: ReactNode; dark?: ReactNode }) {
  return (
    <div className="ds-surfaces">
      <div className="ds-surfaces__panel">{light}</div>
      <div className="ds-surfaces__panel site-hero-surface">{dark}</div>
    </div>
  );
}

const forwardArrow = <ArrowRight className="site-arrow" size={18} aria-hidden="true" />;
const backArrow = <ArrowLeft className="site-arrow site-arrow--back" size={18} aria-hidden="true" />;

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
export const examples: Readonly<Record<string, (item: DesignItem) => ReactNode>> = {
  "--site-anchor-offset": () => <AnchorExample />,
  "--site-focus-colour": () => (
    <>
      <Surfaces
        light={<button className="site-button" type="button">On a light surface</button>}
        dark={<button className="site-button" type="button">On a dark surface</button>}
      />
      <p className="ds-caption">Press Tab to move onto these buttons. The dark panel is the hero surface, which switches the ring colour.</p>
    </>
  ),
  ".site-arrow": () => (
    <>
      <Surfaces
        light={<Link className="site-text-link ds-surfaces__link" to={publicRoutePaths.articles}>{backArrow} All articles</Link>}
        dark={<Link className="site-text-link ds-surfaces__link" to={publicRoutePaths.workingWithJoel}>Working with Joel {forwardArrow}</Link>}
      />
      <p className="ds-caption">Hover over the links to see the arrows move, at the shared hover timing.</p>
    </>
  ),
  "--font-serif": scale("fontFamily", "Counselling for the life you live"),
  "--type-body": scale("fontSize", "Online counselling and therapy across Australia", "ds-scale--text"),
  "--type-display-large": scale("fontSize", "Get in touch", "ds-scale--headings"),
  "--leading-display": scale("lineHeight", "Counselling for the life you live, online and across Australia", "ds-scale--leading"),
  "--tracking-display": scale("letterSpacing", "Counselling for the life you live"),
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
  ".site-label": () => (
    <div className="ds-types">
      <TypeSample className="site-label site-label--large">Online session fees</TypeSample>
      <TypeSample className="site-label">Initial consult</TypeSample>
      <TypeSample className="site-label site-label--small">Published</TypeSample>
    </div>
  ),
  ".site-section-paper": ({ api }) => (
    <div className="ds-sections">
      {api.map(name => (
        <section className={`ds-section ${name.slice(1)}`} key={name}><SectionContent name={name} /></section>
      ))}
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
  ".site-text-link": () => (
    <Surfaces
      light={(
        <p className="site-text-links">
          You can <Link to={publicRoutePaths.contact}>send an enquiry</Link> or read <Link to={publicRoutePaths.workingWithJoel}>how I work</Link>.
        </p>
      )}
    />
  ),
  ".site-arrow-link": () => (
    <Surfaces
      light={<Link className="site-arrow-link" to={publicRoutePaths.inclusion}><span>Inclusive counselling</span>{forwardArrow}</Link>}
      dark={(
        <div className="site-arrow-links">
          <Link className="site-arrow-link" to={publicRoutePaths.contact}><span>Get in touch</span>{forwardArrow}</Link>
          <Link className="site-arrow-link" to={publicRoutePaths.articles}>{backArrow}<span>Articles</span></Link>
        </div>
      )}
    />
  ),
  ".site-button": () => (
    <Surfaces
      light={(
        <>
          <button className="site-button site-button--large" type="button">Large {forwardArrow}</button>
          <button className="site-button" type="button">Standard</button>
          <button className="site-button" type="button" disabled>Disabled</button>
        </>
      )}
      dark={<button className="site-button" type="button">Light, through the hooks {forwardArrow}</button>}
    />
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
