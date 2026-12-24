import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { CatalogueRecord } from "./catalogue";
import { catalogues } from "./catalogueSource";
import CataloguePage, { type Specimens } from "./CataloguePage";
import DesignSystemSpecimen, { RecordDetails, RecordIdentity, RecordMarkdown, recordAnchor } from "./DesignSystemSpecimen";

type Token = `--${string}`;

type Swatch = {
  token: Token;
  /** Material a translucent token is composited over, both in the swatch and its reported value. */
  over?: Token;
  /** Shown only as a translucent hue, so the swatch states it rather than implying a solid surface. */
  translucentOnly?: boolean;
};

type ContrastPair = {
  text: Token;
  surface: Token;
  surfaceOver?: Token;
  /** Non-text pairs are graded against the 3:1 boundary guideline rather than text thresholds. */
  nonText?: boolean;
};

type ColourSpecimen = { swatches: readonly Swatch[]; pairs: readonly ContrastPair[] };

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

/** Live swatches and contrast checks, keyed by each colour record's first identifier. */
const colourSpecimens: Readonly<Record<Token, ColourSpecimen>> = {
  "--ink": {
    swatches: [{ token: "--ink" }, { token: "--body" }, { token: "--muted" }],
    pairs: [
      { text: "--ink", surface: "--paper" },
      { text: "--body", surface: "--paper" },
      { text: "--muted", surface: "--paper" },
      { text: "--muted", surface: "--section-warm" },
    ],
  },
  "--chalk": {
    swatches: [{ token: "--chalk" }],
    pairs: [{ text: "--ink", surface: "--chalk" }, { text: "--chalk", surface: "--cedar-dark" }],
  },
  "--paper": { swatches: [{ token: "--paper" }], pairs: [{ text: "--body", surface: "--paper" }] },
  "--section-warm": {
    swatches: [{ token: "--section-warm" }],
    pairs: [
      { text: "--ink", surface: "--section-warm" },
      { text: "--body", surface: "--section-warm" },
      { text: "--muted", surface: "--section-warm" },
    ],
  },
  "--section-warm-deep": {
    swatches: [{ token: "--section-warm-deep" }],
    pairs: [{ text: "--ink", surface: "--section-warm-deep" }],
  },
  "--line": { swatches: [{ token: "--line" }], pairs: [{ text: "--line", surface: "--chalk", nonText: true }] },
  "--field-placeholder": {
    swatches: [{ token: "--field-placeholder" }],
    pairs: [{ text: "--field-placeholder", surface: "--chalk" }],
  },
  "--cedar": {
    swatches: [{ token: "--cedar" }],
    pairs: [{ text: "--chalk", surface: "--cedar" }, { text: "--cedar", surface: "--paper" }],
  },
  "--cedar-dark": {
    swatches: [{ token: "--cedar-dark" }],
    pairs: [
      { text: "--chalk", surface: "--cedar-dark" },
      { text: "--cedar-dark", surface: "--paper" },
      { text: "--cedar-dark", surface: "--section-warm" },
      { text: "--cedar-dark", surface: "--section-sage" },
    ],
  },
  "--section-sage": {
    swatches: [{ token: "--section-sage" }],
    pairs: [
      { text: "--ink", surface: "--section-sage" },
      { text: "--body", surface: "--section-sage" },
      { text: "--section-sage", surface: "--cedar-dark" },
    ],
  },
  "--sage": {
    swatches: [{ token: "--sage" }, { token: "--sage-deep" }, { token: "--sage-glow", translucentOnly: true }],
    pairs: [{ text: "--sage", surface: "--cedar-dark" }, { text: "--cedar-dark", surface: "--sage-deep" }],
  },
  "--mist": { swatches: [{ token: "--mist" }], pairs: [{ text: "--mist", surface: "--cedar-dark" }] },
  "--section-dark-rule": { swatches: [{ token: "--section-dark-rule", over: "--cedar-dark" }], pairs: [] },
  "--earth-tan": {
    swatches: [{ token: "--earth-tan" }],
    pairs: [{ text: "--ink", surface: "--earth-tan" }, { text: "--cedar-dark", surface: "--earth-tan" }],
  },
  "--portrait-panel": {
    swatches: [{ token: "--portrait-panel" }],
    pairs: [{ text: "--chalk", surface: "--portrait-panel" }],
  },
  "--portrait-frame": {
    swatches: [{ token: "--portrait-frame" }],
    pairs: [{ text: "--portrait-panel", surface: "--portrait-frame", nonText: true }],
  },
  "--portrait-shadow": { swatches: [{ token: "--portrait-shadow", translucentOnly: true }], pairs: [] },
  "--portrait-footer-tint": {
    swatches: [{ token: "--portrait-footer-tint", over: "--portrait-panel" }],
    pairs: [{ text: "--chalk", surface: "--portrait-footer-tint", surfaceOver: "--portrait-panel" }],
  },
  "--emergency": {
    swatches: [
      { token: "--emergency" },
      { token: "--emergency-ink" },
      { token: "--emergency-hover" },
      { token: "--emergency-active" },
      { token: "--emergency-surface" },
    ],
    pairs: [
      { text: "--chalk", surface: "--emergency" },
      { text: "--emergency-ink", surface: "--emergency-surface" },
      { text: "--emergency", surface: "--emergency-surface" },
    ],
  },
  "--error-rule": {
    swatches: [{ token: "--error-rule" }, { token: "--error-ink" }, { token: "--error-surface" }],
    pairs: [{ text: "--error-ink", surface: "--error-surface" }],
  },
};

const typographySamples: Readonly<Record<string, { element: "p" | "h4"; className: string; sample: string }>> = {
  ".site-reading": {
    element: "p",
    className: "site-reading",
    sample: "Counselling can help you make sense of what is happening and look at what might need to change.",
  },
  ".site-reading--lead": {
    element: "p",
    className: "site-reading site-reading--lead",
    sample: "I’m Joel Griffiths. I offer online counselling to individuals and couples across Australia.",
  },
  ".site-section-title": { element: "h4", className: "site-section-title", sample: "What you can bring" },
};

/* Colour values are resolved from the live production tokens, so the page cannot drift from source. */

function parseComputedColour(value: string): Rgba | null {
  const channels = value.match(/[\d.]+/g)?.map(Number);

  if (!channels || channels.length < 3) {
    return null;
  }

  return [channels[0], channels[1], channels[2], channels[3] ?? 1];
}

function composite([red, green, blue, alpha]: Rgba, [baseRed, baseGreen, baseBlue]: Rgba): Rgba {
  return [
    red * alpha + baseRed * (1 - alpha),
    green * alpha + baseGreen * (1 - alpha),
    blue * alpha + baseBlue * (1 - alpha),
    1,
  ];
}

function toHex([red, green, blue]: Rgba) {
  return (
    "#" +
    [red, green, blue]
      .map((channel) => Math.round(channel).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function relativeLuminance([red, green, blue]: Rgba) {
  const [linearRed, linearGreen, linearBlue] = [red, green, blue].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * linearRed + 0.7152 * linearGreen + 0.0722 * linearBlue;
}

function contrastRatio(first: Rgba, second: Rgba) {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function collectTokens() {
  const tokens = new Set<Token>();

  for (const { swatches, pairs } of Object.values(colourSpecimens)) {
    for (const swatch of swatches) {
      tokens.add(swatch.token);
      if (swatch.over) tokens.add(swatch.over);
    }
    for (const pair of pairs) {
      tokens.add(pair.text);
      tokens.add(pair.surface);
      if (pair.surfaceOver) tokens.add(pair.surfaceOver);
    }
  }

  return tokens;
}

function useResolvedColours() {
  const [colours, setColours] = useState<ReadonlyMap<Token, Rgba>>(new Map());

  useEffect(() => {
    const probe = document.createElement("span");
    probe.hidden = true;
    document.body.append(probe);

    const resolved = new Map<Token, Rgba>();
    for (const token of collectTokens()) {
      probe.style.color = `var(${token})`;
      const colour = parseComputedColour(getComputedStyle(probe).color);
      if (colour) resolved.set(token, colour);
    }

    probe.remove();
    setColours(resolved);
  }, []);

  return colours;
}

function resolveLayered(colours: ReadonlyMap<Token, Rgba>, token: Token, over?: Token) {
  const colour = colours.get(token);
  if (!colour) return null;

  const base = over ? colours.get(over) : undefined;
  return base ? composite(colour, base) : colour;
}

function grade(ratio: number, nonText: boolean) {
  if (nonText) {
    return ratio >= 3 ? "3:1" : "Below 3:1";
  }

  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  return "Below AA";
}

function swatchStyle({ token, over }: Swatch): CSSProperties {
  return {
    background: over ? `linear-gradient(var(${token}), var(${token})), var(${over})` : `var(${token})`,
  };
}

function ColourSwatch({ colours, swatch }: { colours: ReadonlyMap<Token, Rgba>; swatch: Swatch }) {
  const value = resolveLayered(colours, swatch.token, swatch.over);
  const alpha = colours.get(swatch.token)?.[3] ?? 1;

  return (
    <li className="system-palette__chip">
      <span className="system-palette__swatch" style={swatchStyle(swatch)} aria-hidden="true" />
      <code>{swatch.token}</code>
      <span className="system-palette__value">
        {value ? toHex(value) : "—"}
        {swatch.over && alpha < 1 ? <span>{`${Math.round(alpha * 100)}% on ${swatch.over}`}</span> : null}
        {swatch.translucentOnly ? <span>Translucent only</span> : null}
      </span>
    </li>
  );
}

function ContrastSample({ colours, pair }: { colours: ReadonlyMap<Token, Rgba>; pair: ContrastPair }) {
  const surface = resolveLayered(colours, pair.surface, pair.surfaceOver);
  const text = colours.get(pair.text);
  const ratio = surface && text ? contrastRatio(composite(text, surface), surface) : null;
  const result = ratio === null ? null : grade(ratio, Boolean(pair.nonText));
  const fails = result?.startsWith("Below") ?? false;

  return (
    <li className="system-contrast" data-contrast-result={fails ? "below" : "meets"}>
      <span
        className="system-contrast__sample"
        style={{
          ...swatchStyle({ token: pair.surface, over: pair.surfaceOver }),
          color: `var(${pair.text})`,
        }}
        aria-hidden="true"
      >
        {pair.nonText ? <span className="system-contrast__boundary" /> : "Aa"}
      </span>
      <span className="system-contrast__label">
        <code>{pair.text}</code> on <code>{pair.surface}</code>
      </span>
      <span className="system-contrast__ratio">
        {ratio === null ? "—" : `${ratio.toFixed(2)}:1`}
        {result ? <em>{result}</em> : null}
      </span>
    </li>
  );
}

function RecordText({ record }: { record: CatalogueRecord }) {
  return (
    <>
      <RecordIdentity record={record} />
      <div className="system-record__contract"><RecordMarkdown>{record.fields.Contract ?? ""}</RecordMarkdown></div>
      <RecordDetails record={record} />
    </>
  );
}

function ColourRecordRow({ colours, record, specimen }: {
  colours: ReadonlyMap<Token, Rgba>;
  record: CatalogueRecord;
  specimen: ColourSpecimen;
}) {
  return (
    <article className="system-colour-record" data-design-system-status="supported">
      <div className="system-colour-record__identity">
        <RecordText record={record} />
      </div>

      <ul className="system-palette__chips" aria-label={`${record.identifiers.join(", ")} values`}>
        {specimen.swatches.map((swatch) => (
          <ColourSwatch key={swatch.token} colours={colours} swatch={swatch} />
        ))}
      </ul>

      {specimen.pairs.length > 0 ? (
        <ul className="system-colour-record__contrast" aria-label={`${record.identifiers[0]} contrast pairs`}>
          {specimen.pairs.map((pair) => (
            <ContrastSample key={pair.text + pair.surface} colours={colours} pair={pair} />
          ))}
        </ul>
      ) : (
        <p className="system-colour-record__decorative">Decorative or translucent only; never carries text.</p>
      )}
    </article>
  );
}

/** One strip of every palette swatch, in catalogue order, linking to its record. */
function PaletteOverview({ records }: { records: readonly CatalogueRecord[] }) {
  return (
    <div className="system-palette-overview" aria-label="Palette overview">
      {records.flatMap((record) => {
        const specimen = colourSpecimens[record.identifiers[0] as Token];
        return specimen ? [(
          <a key={record.identifiers[0]} className="system-palette-overview__family" href={`#${recordAnchor(record)}`}>
            <span className="system-palette-overview__strip" aria-hidden="true">
              {specimen.swatches.map((swatch) => (
                <span key={swatch.token} style={swatchStyle(swatch)} title={swatch.token} />
              ))}
            </span>
            <strong>{record.identifiers[0]}</strong>
          </a>
        )] : [];
      })}
    </div>
  );
}

/** Size, weight, leading and tracking as the browser computes them for the sample at this width. */
function useComputedType<Element extends HTMLElement>() {
  const ref = useRef<Element>(null);
  const [facts, setFacts] = useState<readonly (readonly [string, string])[]>([]);

  useEffect(() => {
    const read = () => {
      if (!ref.current) return;
      const style = getComputedStyle(ref.current);
      setFacts([
        ["Family", style.fontFamily.split(",")[0].replace(/["']/g, "")],
        ["Size", style.fontSize],
        ["Weight", style.fontWeight],
        ["Leading", style.lineHeight],
        ["Tracking", style.letterSpacing],
      ]);
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  return { ref, facts };
}

function TypographyRecord({ record }: { record: CatalogueRecord }) {
  const { element: Sample, className, sample } = typographySamples[record.identifiers[0]];
  const { ref, facts } = useComputedType<HTMLParagraphElement & HTMLHeadingElement>();

  return (
    <article className="system-reading-record" data-design-system-status="supported">
      <div className="system-reading-record__stage">
        <Sample ref={ref} className={className}>{sample}</Sample>
      </div>
      <div className="system-reading-record__body">
        <RecordText record={record} />
        <dl className="system-reading-record__facts" aria-label="Computed at this width">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

function useAnchorOffset() {
  const [offset, setOffset] = useState<string | null>(null);

  useEffect(() => {
    const probe = document.createElement("div");
    probe.hidden = true;
    probe.style.paddingTop = "var(--site-anchor-offset)";
    document.body.append(probe);
    setOffset(getComputedStyle(probe).paddingTop);
    probe.remove();
  }, []);

  return offset;
}

function AnchorOffsetRecord({ record }: { record: CatalogueRecord }) {
  const anchorOffset = useAnchorOffset();

  return (
    <article className="system-layout-record" data-design-system-status="supported">
      <div className="system-layout-record__diagram" aria-hidden="true">
        <span className="system-layout-record__header">Sticky header</span>
        <span className="system-layout-record__gap">{anchorOffset ?? "—"}</span>
        <span className="system-layout-record__target">Scroll target</span>
      </div>
      <div className="system-reading-record__body">
        <RecordText record={record} />
      </div>
    </article>
  );
}

function FoundationsPage() {
  const colours = useResolvedColours();
  const specimens: Specimens = {
    ...Object.fromEntries(Object.entries(colourSpecimens).map(([key, specimen]) => [
      key,
      (record: CatalogueRecord) => <ColourRecordRow colours={colours} record={record} specimen={specimen} />,
    ])),
    ...Object.fromEntries(Object.keys(typographySamples).map((key) => [
      key,
      (record: CatalogueRecord) => <TypographyRecord record={record} />,
    ])),
    "--site-anchor-offset": (record) => <AnchorOffsetRecord record={record} />,
    "--site-focus-colour": (record) => (
      <DesignSystemSpecimen
        record={record}
        caption="Press Tab to move onto these buttons. The dark panel is the production hero surface, which switches the ring colour."
      >
        <div className="system-focus-example">
          <div className="system-focus-example__panel">
            <button type="button">On a light material</button>
          </div>
          <div className="system-focus-example__panel site-hero-surface">
            <button type="button">On a dark material</button>
          </div>
        </div>
      </DesignSystemSpecimen>
    ),
  };
  const colourSection = catalogues.foundations.sections.find((section) =>
    section.records.some((record) => record.identifiers[0] in colourSpecimens));

  return (
    <CataloguePage
      name="foundations"
      title="Foundations"
      description="Typography, the site palette, layout and accessibility foundations, read from the foundations catalogue and resolved from the live production tokens."
      specimens={specimens}
      sectionExtras={colourSection ? { [colourSection.title]: <PaletteOverview records={colourSection.records} /> } : {}}
    />
  );
}

export default FoundationsPage;
