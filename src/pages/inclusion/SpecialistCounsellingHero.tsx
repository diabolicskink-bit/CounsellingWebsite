import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { publicRoutePaths } from "../../app/routes";
import "./specialist-counselling-hero.css";

type SpecialistCounsellingHeroProps = {
  eyebrow: string;
  statement: ReactNode;
};

// Opening for the specialist pages beneath Inclusion; each page supplies its own wording.
export default function SpecialistCounsellingHero({ eyebrow, statement }: SpecialistCounsellingHeroProps) {
  return (
    <section className="site-hero site-hero-surface specialist-counselling-hero">
      <Container>
        <HeroIntro eyebrow={eyebrow} heading="eyebrow">{statement}</HeroIntro>

        <nav className="specialist-counselling-hero__actions site-arrow-links" aria-label="Page actions">
          <Link className="site-arrow-link" to={publicRoutePaths.contact}>
            <span>Make an enquiry</span>
            <ArrowRight className="site-arrow" size={18} aria-hidden="true" />
          </Link>
          <Link className="site-arrow-link" to={publicRoutePaths.inclusion}>
            <ArrowLeft className="site-arrow site-arrow--back" size={18} aria-hidden="true" />
            <span>Back to inclusive counselling</span>
          </Link>
        </nav>
      </Container>
    </section>
  );
}
