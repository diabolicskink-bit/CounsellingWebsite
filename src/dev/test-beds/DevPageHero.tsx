import type { ReactNode } from "react";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";

type Props = {
  badge: string;
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
};

export default function DevPageHero({ badge, title, description, children }: Props) {
  return (
    <section className="site-hero site-hero-surface test-bed-hero">
      <Container className="test-bed-hero__layout">
        <div>
          <HeroIntro eyebrow={badge} heading="eyebrow">{title}</HeroIntro>
        </div>
        <div className="test-bed-hero__panel">
          <p>{description}</p>
          {children}
        </div>
      </Container>
    </section>
  );
}
