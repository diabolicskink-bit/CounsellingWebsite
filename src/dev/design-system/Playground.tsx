import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { Snippet } from "./Snippet";
import "./playground.css";

type PreviewProps = {
  title: string;
  controls?: ReactNode;
  children: ReactNode;
  code?: string;
};

/** Change the space available to the real component without overriding its responsive CSS. */
export function Preview({ title, controls, children, code }: PreviewProps) {
  const [width, setWidth] = useState("auto");
  const [custom, setCustom] = useState("600");
  const pixels = Math.min(2560, Math.max(320, Math.round(Number(custom))));
  const frameWidth = width === "custom" ? pixels : width;

  return (
    <div className="ds-preview">
      <fieldset className="ds-preview__settings">
        <legend>{title} preview</legend>
        {controls}
        <div className="ds-preview__row">
          <label>
            Frame width
            <select value={width} onChange={event => setWidth(event.target.value)}>
              <option value="auto">Fit panel</option>
              <option value="390px">390 px</option>
              <option value="768px">768 px</option>
              <option value="1280px">1280 px</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          {width === "custom" && (
            <label>
              Width in px (320–2560)
              <input
                type="number"
                min={320}
                max={2560}
                value={custom}
                onChange={event => setCustom(event.target.value)}
                onBlur={() => setCustom(String(pixels))}
              />
            </label>
          )}
          <p>Container queries follow the frame. Media queries and viewport units follow your browser.</p>
        </div>
      </fieldset>
      <div
        className="ds-preview__scroller"
        role="group"
        aria-label={`${title} example`}
        tabIndex={width === "auto" ? undefined : 0}
      >
        <div className="site-page ds-preview__page" style={{ width: frameWidth }}>{children}</div>
      </div>
      {code && <Snippet code={code} />}
    </div>
  );
}

// Text pasted into the playground must remain text when the snippet is pasted into a TSX file.
const jsxText = (text: string) => /[<>{}&\n]/.test(text) ? `{${JSON.stringify(text)}}` : text;

type Hooks = Record<`--${string}`, string>;

function hookAttribute(hooks: Hooks) {
  if (!Object.keys(hooks).length) return "";
  const declarations = JSON.stringify(hooks, null, 2).replaceAll("\n", "\n  ");
  return `\n  style={${declarations} as React.CSSProperties}\n`;
}

const heroPresets = {
  Default: {
    eyebrow: "Online counselling and therapy across Australia",
    statement: "Counselling for the",
    emphasis: "life you live.",
    size: "",
    measure: "",
  },
  "Short title": {
    eyebrow: "Contact and fees",
    statement: "Get in touch",
    emphasis: "",
    size: "--type-display-large",
    measure: "100%",
  },
  "Long title": {
    eyebrow: "",
    statement: "What to expect when you start online counselling as an individual or as a couple",
    emphasis: "",
    size: "--type-section-title",
    measure: "24ch",
  },
};

export function HeroPlayground() {
  const [hero, setHero] = useState(heroPresets.Default);
  const [surface, setSurface] = useState("hero");
  const [eyebrowHeading, setEyebrowHeading] = useState(false);
  const classes = surface === "hero" ? "site-hero site-hero-surface" : `site-hero site-surface-${surface}`;
  const eyebrow = hero.eyebrow.trim();
  const emphasis = hero.emphasis.trim();
  const statement = hero.statement.trim() || (emphasis ? "" : "Your statement");
  const hooks: Hooks = {};
  if (hero.size) hooks["--site-hero-statement-size"] = `var(${hero.size})`;
  if (hero.measure) hooks["--site-hero-statement-max-width"] = hero.measure;

  const controls = (
    <>
      <div className="ds-preview__row">
        {Object.entries(heroPresets).map(([name, preset]) => (
          <button key={name} type="button" onClick={() => setHero(preset)}>{name}</button>
        ))}
      </div>
      <div className="ds-preview__row">
        <SurfaceSelect label="Surface" value={surface} onChange={setSurface} variant="hero" />
        {eyebrow && (
          <Toggle checked={eyebrowHeading} onChange={setEyebrowHeading}>Use the eyebrow as the h1</Toggle>
        )}
      </div>
      <div className="ds-preview__row">
        <label className="ds-preview__wide">
          Eyebrow (optional)
          <input value={hero.eyebrow} onChange={event => setHero({ ...hero, eyebrow: event.target.value })} />
        </label>
        <label>
          Type size
          <select value={hero.size} onChange={event => setHero({ ...hero, size: event.target.value })}>
            <option value="">Display (default)</option>
            <option value="--type-display-large">Large display</option>
            <option value="--type-section-title">Section title</option>
          </select>
        </label>
        <label>
          Maximum width
          <select value={hero.measure} onChange={event => setHero({ ...hero, measure: event.target.value })}>
            <option value="">Default</option>
            <option>14ch</option>
            <option>20ch</option>
            <option>24ch</option>
            <option>100%</option>
          </select>
        </label>
      </div>
      <div className="ds-preview__row">
        <label className="ds-preview__wide">
          Statement
          <textarea
            rows={2}
            placeholder="Your statement"
            value={hero.statement}
            onChange={event => setHero({ ...hero, statement: event.target.value })}
          />
        </label>
        <label>
          Emphasised ending (optional)
          <input value={hero.emphasis} onChange={event => setHero({ ...hero, emphasis: event.target.value })} />
        </label>
      </div>
    </>
  );

  const content = <>{statement}{statement && emphasis && " "}{emphasis && <em>{emphasis}</em>}</>;
  const ending = emphasis ? `${statement ? " " : ""}<em>${jsxText(emphasis)}</em>` : "";
  const body = jsxText(statement) + ending;
  const intro = eyebrow
    ? `<HeroIntro eyebrow={${JSON.stringify(eyebrow)}}${eyebrowHeading ? ' heading="eyebrow"' : ""}>${body}</HeroIntro>`
    : `<h1 className="site-hero__statement">${body}</h1>`;
  const code = `<section className="${classes}"${hookAttribute(hooks)}>
  <Container>
    ${intro}
  </Container>
</section>`;

  return (
    <Preview title="Hero" controls={controls} code={code}>
      <section className={classes} style={hooks as CSSProperties}>
        <Container>
          {eyebrow
            ? <HeroIntro eyebrow={eyebrow} heading={eyebrowHeading ? "eyebrow" : "statement"}>{content}</HeroIntro>
            : <h1 className="site-hero__statement">{content}</h1>}
        </Container>
      </section>
    </Preview>
  );
}

function SurfaceSelect({ label, value, onChange, variant }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  variant?: "hero" | "panel";
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={event => onChange(event.target.value)}>
        {variant === "hero" && <option value="hero">Hero gradient</option>}
        <option value="paper">Paper</option>
        <option value="warm">Warm</option>
        <option value="sage">Sage</option>
        <option value="dark">Dark</option>
        {variant === "panel" && <option value="light">Light surface on chalk</option>}
      </select>
    </label>
  );
}

function Toggle({ children, checked, onChange }: {
  children: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      {children}
    </label>
  );
}

export function SectionPlayground() {
  const [surface, setSurface] = useState("sage");
  const [shorthand, setShorthand] = useState(false);
  const [spaced, setSpaced] = useState(true);
  const classes = shorthand ? `site-section-${surface}` : `site-section site-surface-${surface}`;
  const hooks: Hooks = spaced ? {} : { "--site-section-space": "0" };
  const controls = (
    <div className="ds-preview__row">
      <SurfaceSelect label="Section surface" value={surface} onChange={setSurface} />
      <Toggle checked={spaced} onChange={setSpaced}>Section spacing</Toggle>
      <Toggle checked={shorthand} onChange={setShorthand}>Use shorthand</Toggle>
    </div>
  );
  const code = `<section className="${classes}"${hookAttribute(hooks)}>
  <Container>
    <h2 className="site-section-title">What you can bring</h2>
    <p className="site-reading" style={{ marginTop: 16 }}>You can start with whatever feels most important to you.</p>
  </Container>
</section>`;
  return (
    <Preview title="Section" controls={controls} code={code}>
      <section className={classes} style={hooks as CSSProperties}>
        <Container>
          <h2 className="site-section-title">What you can bring</h2>
          <p className="site-reading" style={{ marginTop: 16 }}>You can start with whatever feels most important to you.</p>
        </Container>
      </section>
    </Preview>
  );
}

export function SurfacePlayground() {
  const [outer, setOuter] = useState("dark");
  const [inner, setInner] = useState("paper");
  const chalk = inner === "light";
  const controls = (
    <div className="ds-preview__row">
      <SurfaceSelect label="Outer surface" value={outer} onChange={setOuter} />
      <SurfaceSelect label="Nested panel" value={inner} onChange={setInner} variant="panel" />
      <p>Tab between the links to check each surface’s focus ring.</p>
    </div>
  );
  const code = `<div className="site-surface-${outer}" style={{ padding: 24 }}>
  <h2>Online counselling</h2>
  <p className="site-reading">
    Read about <Link className="site-text-link" to={publicRoutePaths.workingWithJoel}>working with Joel</Link>.
  </p>
  <div className="site-surface-${inner}" style={{ marginTop: 24, padding: 20${chalk ? ', background: "var(--chalk)"' : ""} }}>
    <h3>Getting started</h3>
    <p className="site-reading">
      You can <Link className="site-text-link" to={publicRoutePaths.contact}>ask about fees</Link>.
    </p>
  </div>
</div>`;
  return (
    <Preview title="Surface" controls={controls} code={code}>
      <div className={`site-surface-${outer}`} style={{ padding: 24 }}>
        <h2>Online counselling</h2>
        <p className="site-reading">
          Read about <Link className="site-text-link" to={publicRoutePaths.workingWithJoel}>working with Joel</Link>.
        </p>
        <div
          className={`site-surface-${inner}`}
          style={{ marginTop: 24, padding: 20, background: chalk ? "var(--chalk)" : undefined }}
        >
          <h3>Getting started</h3>
          <p className="site-reading">
            You can <Link className="site-text-link" to={publicRoutePaths.contact}>ask about fees</Link>.
          </p>
        </div>
      </div>
    </Preview>
  );
}

const lightButton: Hooks = {
  "--site-button-surface": "var(--section-warm)",
  "--site-button-surface-hover": "var(--section-sage)",
  "--site-button-text": "var(--cedar-dark)",
};

export function ButtonPlayground() {
  const [label, setLabel] = useState("Send enquiry");
  const [large, setLarge] = useState(false);
  const [arrow, setArrow] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [dark, setDark] = useState(false);
  const [presses, setPresses] = useState(0);
  const text = label.trim() || "Action";
  const classes = large ? "site-button site-button--large" : "site-button";
  const hooks = dark ? lightButton : {};
  const controls = (
    <div className="ds-preview__row">
      <label className="ds-preview__wide">
        Button label
        <input value={label} placeholder="Action" onChange={event => setLabel(event.target.value)} />
      </label>
      <Toggle checked={large} onChange={setLarge}>Large</Toggle>
      <Toggle checked={arrow} onChange={setArrow}>Arrow</Toggle>
      <Toggle checked={disabled} onChange={setDisabled}>Disabled</Toggle>
      <Toggle checked={dark} onChange={setDark}>Light on dark</Toggle>
    </div>
  );
  const icon = arrow ? '\n  <ArrowRight className="site-arrow" size={18} aria-hidden="true" />' : "";
  const code = `<button type="button" className="${classes}"${disabled ? " disabled" : ""}${hookAttribute(hooks)}>
  <span>${jsxText(text)}</span>${icon}
</button>`;
  return (
    <Preview title="Button" controls={controls} code={code}>
      <div className={dark ? "site-surface-dark" : "site-surface-paper"} style={{ padding: 24 }}>
        <button
          type="button"
          className={classes}
          disabled={disabled}
          style={hooks as CSSProperties}
          onClick={() => setPresses(count => count + 1)}
        >
          <span>{text}</span>
          {arrow && <ArrowRight className="site-arrow" size={18} aria-hidden="true" />}
        </button>
        <p className="ds-preview__status" role="status">
          {presses === 1 ? "1 preview click" : `${presses} preview clicks`}
        </p>
      </div>
    </Preview>
  );
}
