import { useLayoutEffect, useState, type CSSProperties } from "react";
import type { DesignItem } from "./registry";

type Token = `--${string}`;
type Rgba = readonly [red: number, green: number, blue: number, alpha: number];
export type Colours = ReadonlyMap<Token, Rgba>;

type ContrastPair = {
  text: Token;
  surface: Token;
  /** Rules and boundaries are graded against 3:1 rather than the text thresholds. */
  nonText?: boolean;
};

/** Translucent colours drawn over the material they are used on, so the swatch shows what visitors see. */
const shownOver: ReadonlyMap<Token, Token> = new Map([
  ["--section-dark-rule", "--cedar-dark"],
  ["--portrait-footer-tint", "--portrait-panel"],
]);

/** The pairs each colour is used in, keyed by the item's first token. Colours without pairs never carry text. */
export const contrastPairs: Readonly<Record<Token, readonly ContrastPair[]>> = {
  "--ink": [
    { text: "--ink", surface: "--paper" },
    { text: "--body", surface: "--paper" },
    { text: "--muted", surface: "--paper" },
    { text: "--muted", surface: "--section-warm" },
  ],
  "--chalk": [{ text: "--ink", surface: "--chalk" }, { text: "--chalk", surface: "--cedar-dark" }],
  "--paper": [{ text: "--body", surface: "--paper" }],
  "--section-warm": [
    { text: "--ink", surface: "--section-warm" },
    { text: "--body", surface: "--section-warm" },
    { text: "--muted", surface: "--section-warm" },
  ],
  "--section-warm-deep": [{ text: "--ink", surface: "--section-warm-deep" }],
  "--line": [{ text: "--line", surface: "--chalk", nonText: true }],
  "--field-placeholder": [{ text: "--field-placeholder", surface: "--chalk" }],
  "--cedar": [{ text: "--chalk", surface: "--cedar" }, { text: "--cedar", surface: "--paper" }],
  "--cedar-dark": [
    { text: "--chalk", surface: "--cedar-dark" },
    { text: "--cedar-dark", surface: "--paper" },
    { text: "--cedar-dark", surface: "--section-warm" },
    { text: "--cedar-dark", surface: "--section-sage" },
  ],
  "--section-sage": [
    { text: "--ink", surface: "--section-sage" },
    { text: "--body", surface: "--section-sage" },
    { text: "--section-sage", surface: "--cedar-dark" },
  ],
  "--sage": [{ text: "--sage", surface: "--cedar-dark" }, { text: "--cedar-dark", surface: "--sage-deep" }],
  "--mist": [{ text: "--mist", surface: "--cedar-dark" }],
  "--earth-tan": [{ text: "--ink", surface: "--earth-tan" }, { text: "--cedar-dark", surface: "--earth-tan" }],
  "--portrait-panel": [{ text: "--chalk", surface: "--portrait-panel" }],
  "--portrait-frame": [{ text: "--portrait-panel", surface: "--portrait-frame", nonText: true }],
  "--portrait-footer-tint": [{ text: "--chalk", surface: "--portrait-footer-tint" }],
  "--emergency": [
    { text: "--chalk", surface: "--emergency" },
    { text: "--emergency-ink", surface: "--emergency-surface" },
    { text: "--emergency", surface: "--emergency-surface" },
  ],
  "--error-rule": [{ text: "--error-ink", surface: "--error-surface" }],
};

const tokensOf = (item: DesignItem) => item.api.filter((identifier): identifier is Token => identifier.startsWith("--"));

/** Every token the colour examples need, so they can be resolved in one pass. */
export function colourTokens(items: readonly DesignItem[]): Token[] {
  const pairs = Object.values(contrastPairs).flat();
  return [...new Set([
    ...items.flatMap(tokensOf),
    ...pairs.flatMap(({ text, surface }) => [text, surface]),
    ...shownOver.values(),
  ])];
}

/** The colours the browser computes for the live production tokens, so the page cannot drift from source. */
export function useResolvedColours(tokens: readonly Token[]) {
  const [colours, setColours] = useState<Colours>(new Map());

  // Before paint, so the page never shows its examples without their values.
  useLayoutEffect(() => {
    const probe = document.createElement("span");
    probe.hidden = true;
    document.body.append(probe);
    const resolved = new Map<Token, Rgba>();
    for (const token of tokens) {
      probe.style.color = `var(${token})`;
      const channels = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number);
      if (channels && channels.length >= 3) resolved.set(token, [channels[0], channels[1], channels[2], channels[3] ?? 1]);
    }
    probe.remove();
    setColours(resolved);
  }, [tokens]);

  return colours;
}

function composite([red, green, blue, alpha]: Rgba, [baseRed, baseGreen, baseBlue]: Rgba): Rgba {
  return [red * alpha + baseRed * (1 - alpha), green * alpha + baseGreen * (1 - alpha), blue * alpha + baseBlue * (1 - alpha), 1];
}

const toHex = ([red, green, blue]: Rgba) =>
  `#${[red, green, blue].map(channel => Math.round(channel).toString(16).padStart(2, "0")).join("").toUpperCase()}`;

function luminance([red, green, blue]: Rgba) {
  const [r, g, b] = [red, green, blue].map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(first: Rgba, second: Rgba) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The colour a token shows as, once a translucent one is over its material. */
function shownColour(colours: Colours, token: Token) {
  const colour = colours.get(token);
  const over = shownOver.get(token);
  const base = over && colours.get(over);
  return colour && base ? composite(colour, base) : colour;
}

function fill(token: Token): CSSProperties {
  const over = shownOver.get(token);
  return { background: over ? `linear-gradient(var(${token}), var(${token})), var(${over})` : `var(${token})` };
}

function gradeOf(ratio: number, nonText = false) {
  if (nonText) return ratio >= 3 ? { label: "3:1", passes: true } : { label: "Below 3:1", passes: false };
  if (ratio >= 7) return { label: "AAA", passes: true };
  return ratio >= 4.5 ? { label: "AA", passes: true } : { label: "Below AA", passes: false };
}

function Swatch({ colours, token }: { colours: Colours; token: Token }) {
  const over = shownOver.get(token);
  const value = shownColour(colours, token);
  const alpha = colours.get(token)?.[3] ?? 1;
  let note = "";
  if (alpha < 1) note = over ? `${Math.round(alpha * 100)}% over ${over}` : "Translucent";

  return (
    <li className="ds-swatch">
      <span className="ds-swatch__fill" style={fill(token)} aria-hidden="true" />
      <code>{token}</code>
      <span className="ds-swatch__value">{value ? toHex(value) : "—"}{note ? <span>{note}</span> : null}</span>
    </li>
  );
}

function Contrast({ colours, pair }: { colours: Colours; pair: ContrastPair }) {
  const surface = shownColour(colours, pair.surface);
  const text = colours.get(pair.text);
  if (!surface || !text) return null;
  const ratio = contrastRatio(composite(text, surface), surface);
  const grade = gradeOf(ratio, pair.nonText);

  return (
    <li className="ds-contrast" data-below={!grade.passes || undefined}>
      <span className="ds-contrast__sample" style={{ ...fill(pair.surface), color: `var(${pair.text})` }} aria-hidden="true">
        {pair.nonText ? <span className="ds-contrast__boundary" /> : "Aa"}
      </span>
      <span className="ds-contrast__label"><code>{pair.text}</code> on <code>{pair.surface}</code></span>
      <span className="ds-contrast__ratio">{`${ratio.toFixed(2)}:1`}<em>{grade.label}</em></span>
    </li>
  );
}

/** Each token in the item as a swatch, then the contrast of the pairs it is used in. */
export function ColourExample({ colours, item }: { colours: Colours; item: DesignItem }) {
  const pairs = contrastPairs[tokensOf(item)[0]] ?? [];
  return (
    <div className="ds-colour">
      <ul className="ds-colour__swatches" aria-label={`${item.name} values`}>
        {tokensOf(item).map(token => <Swatch key={token} colours={colours} token={token} />)}
      </ul>
      {pairs.length ? (
        <ul className="ds-colour__contrast" aria-label={`${item.name} contrast`}>
          {pairs.map(pair => <Contrast key={pair.text + pair.surface} colours={colours} pair={pair} />)}
        </ul>
      ) : <p className="ds-colour__note">Never carries text.</p>}
    </div>
  );
}

/** One strip per colour item, linking to it. */
export function PaletteStrip({ items, anchor }: { items: readonly DesignItem[]; anchor: (item: DesignItem) => string }) {
  return (
    <nav className="ds-palette" aria-label="Palette">
      {items.map(item => (
        <a key={item.name} href={`#${anchor(item)}`}>
          <span className="ds-palette__strip" aria-hidden="true">
            {tokensOf(item).map(token => <span key={token} style={fill(token)} />)}
          </span>
          {item.name}
        </a>
      ))}
    </nav>
  );
}
