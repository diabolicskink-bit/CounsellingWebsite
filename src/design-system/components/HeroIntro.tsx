import type { ReactNode } from "react";
import type { VisitSection } from "../../shared/visits/events";

type HeroIntroProps = {
  eyebrow: string;
  children: ReactNode;
  heading?: "eyebrow" | "statement";
  id?: string;
  "data-visit-section"?: VisitSection;
};

/**
 * @item Hero intro
 * @api <HeroIntro />
 *
 * A short eyebrow and a display statement inside a hero. The statement is the page heading by default.
 * Set `heading="eyebrow"` when the eyebrow names the page and the statement is supporting copy.
 *
 * Supply the statement as children, including any inline emphasis. The `id` and `data-visit-section` go
 * on the `h1`. The two elements are siblings so the page can place them directly in its own layout.
 */
export default function HeroIntro({ eyebrow, children, heading = "statement", ...headingProps }: HeroIntroProps) {
  return heading === "eyebrow" ? (
    <>
      <h1 className="site-hero__eyebrow" {...headingProps}>{eyebrow}</h1>
      <p className="site-hero__statement">{children}</p>
    </>
  ) : (
    <>
      <p className="site-hero__eyebrow">{eyebrow}</p>
      <h1 className="site-hero__statement" {...headingProps}>{children}</h1>
    </>
  );
}
