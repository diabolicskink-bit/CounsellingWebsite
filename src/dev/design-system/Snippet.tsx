import { useState } from "react";
import { Copy } from "lucide-react";

export function Snippet({ code }: { code: string }) {
  const [result, setResult] = useState<{ code: string; message: string }>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setResult({ code, message: "Copied" });
    } catch {
      setResult({ code, message: "Select the code below to copy it manually." });
    }
  }

  return (
    <details className="ds-snippet">
      <summary>Implementation</summary>
      <div>
        <button type="button" onClick={copy}><Copy size={15} aria-hidden /> Copy code</button>
        <span role="status">{result?.code === code && result.message}</span>
      </div>
      <pre tabIndex={0}><code>{code}</code></pre>
    </details>
  );
}

const snippets: Record<string, string> = {
  "<Container />": '<Container className="page-layout">{children}</Container>',
  "<ContactInvitation />": "<ContactInvitation />",
  "<ArticleHero />": "<ArticleHero article={article} />",
  "<HeroIntro />": `<section className="site-hero site-surface-sage">
  <Container>
    <HeroIntro eyebrow="Online counselling" heading="eyebrow">Counselling for the <em>life you live.</em></HeroIntro>
  </Container>
</section>`,
  ".site-reading": '<p className="site-reading site-reading--lead">{introduction}</p>\n<p className="site-reading">{body}</p>',
  ".site-label": '<span className="site-label">{label}</span>',
  ".site-section-title": '<h2 className="site-section-title">{heading}</h2>',
  ".site-hero-surface": '<section className="site-hero-surface">{children}</section>',
  ".site-text-link": '<Link className="site-text-link" to={publicRoutePaths.contact}>Contact</Link>',
  ".site-arrow": '<ArrowRight className="site-arrow" aria-hidden="true" size={18} />',
  ".site-arrow-link": '<Link className="site-arrow-link" to={publicRoutePaths.contact}>\n  <span>Contact</span>\n  <ArrowRight className="site-arrow" size={18} aria-hidden="true" />\n</Link>',
  ".site-portrait": '<figure className="site-portrait">\n  <div className="site-portrait__frame">\n    <img src={src} alt={alt} />\n  </div>\n  <figcaption className="site-portrait__footer">{caption}</figcaption>\n</figure>',
  "--site-hover-timing": "transition: color var(--site-hover-timing);",
  "--site-anchor-offset": "scroll-margin-top: var(--site-anchor-offset);",
  "--site-focus-colour": "--site-focus-colour: var(--site-focus-colour-on-dark);",
};

export function implementation(api: string[]) {
  return snippets[api[0]] ?? api.filter(id => id.startsWith("--")).map(id => `var(${id})`).join("\n");
}
