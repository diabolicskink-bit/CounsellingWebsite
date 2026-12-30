import { ArrowRight } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router-dom";
import { getRouteMetadata, type PublicRoutePath } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import ContactInvitation from "../../design-system/components/ContactInvitation";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import "./home.css";

const homeMetadata = getRouteMetadata(publicRoutePaths.home);

// React 18 passes the lowercase attribute through without a fetchPriority warning.
const highPriorityImageAttributes = { fetchpriority: "high" } as const;

type InclusiveTopicProps = {
  to: PublicRoutePath;
  title: string;
  children: string;
};

function InclusiveTopic({ to, title, children }: InclusiveTopicProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <li>
      <Link
        className="home-inclusive__topic site-surface-light"
        to={to}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div className="home-inclusive__topic-copy">
          <h3 id={titleId}>{title}</h3>
          <p id={descriptionId}>{children}</p>
        </div>
        <ArrowRight aria-hidden="true" className="site-arrow" size={22} strokeWidth={1.5} />
      </Link>
    </li>
  );
}

export default function Home() {
  useDocumentMetadata(homeMetadata.title, homeMetadata.description);

  return (
    <main className="site-page home-page">
      <section className="site-hero site-hero-surface home-page__hero">
        <Container>
          <HeroIntro eyebrow="Online Counselling and Therapy Across Australia" heading="eyebrow">
            Counselling for the <em>life you live</em>.
          </HeroIntro>

          <nav
            className="home-page__hero-actions site-arrow-links"
            aria-label="Page actions"
            data-visit-section="home_intro"
          >
            <Link className="site-arrow-link" to={publicRoutePaths.contact}>
              <span>Get in touch</span>
              <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
            </Link>
            <Link className="site-arrow-link" to={publicRoutePaths.inclusion}>
              <span>Inclusive counselling</span>
              <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
            </Link>
          </nav>
        </Container>
      </section>

      <section className="home-about site-section site-surface-warm" aria-labelledby="home-about-title">
        <Container className="home-about__layout">
          <h2
            className="home-about__heading site-section-title"
            id="home-about-title"
            data-visit-section="home_about"
          >
            About <em>Vive</em>
          </h2>

          <div className="home-about__narrative">
            <p className="site-reading site-reading--lead">
              I’m Joel Griffiths, and Vive Counselling is my online practice for individuals and couples across Australia.
            </p>
            <p className="site-reading">
              Anxiety, depression, perfectionism and people-pleasing can make day-to-day life difficult. You may
              find it hard to switch off or hard to care, while much of your energy goes into getting things right
              and keeping other people happy. Counselling can help you understand these difficulties more clearly
              and look at what might need to change.
            </p>
            <p className="site-reading">
              Trauma can continue to shape daily life and relationships long after the danger itself has passed.
              I work with CPTSD, sexual trauma, and the effects of single or repeated traumatic experiences.
              Knowing that something is over does not always stop your mind or body responding as though it is
              still close.
            </p>
            <p className="site-reading">
              Relationships can become painful without love or care disappearing. You may be caught in the same
              argument, living with distance, dealing with damaged trust, or struggling with sex and intimacy.
              Counselling can help you understand what has become stuck and decide what needs to happen next.
            </p>
            <p className="site-reading">
              Alongside this broader work, I bring specialist knowledge of kink and BDSM, ENM and polyamory, and
              I offer LGBTQIA+ affirming counselling. I’m especially committed to working with people who may have
              struggled to find suitable therapy because their sexuality, gender, identity, relationships, sex work
              or diagnosis were misunderstood or treated as the problem.
            </p>
          </div>

          <figure className="home-about__portrait site-portrait">
            <div className="home-about__portrait-frame site-portrait__frame">
              <img
                src="/joel-griffiths-homepage-portrait.jpg"
                alt="Joel Griffiths"
                width="744"
                height="1123"
                decoding="async"
                {...highPriorityImageAttributes}
              />
            </div>
            <Link className="home-about__portrait-link site-portrait__footer" to={publicRoutePaths.workingWithJoel}>
              <span>Working with Joel</span>
              <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
            </Link>
          </figure>
        </Container>
      </section>

      <section className="home-inclusive site-section site-surface-dark" aria-labelledby="home-inclusive-title">
        <Container>
          <header className="home-inclusive__header">
            <h2
              className="home-inclusive__heading site-section-title"
              id="home-inclusive-title"
              data-visit-section="home_inclusive"
            >
              <em>Inclusive</em> practice
            </h2>
            <p className="home-inclusive__copy site-reading">
              I bring specialist knowledge of kink and BDSM, ethical non-monogamy and polyamory, alongside LGBTQIA+
              affirming counselling. I also bring extensive lived experience within these communities. I know
              personally what it is like to encounter the subtle reactions and signs of discomfort that can appear
              when talking about these parts of life, even in therapy.
            </p>
          </header>

          <nav className="home-inclusive__index" aria-label="Inclusive practice topics">
            <ul className="home-inclusive__topics">
              <InclusiveTopic to={publicRoutePaths.kinkBdsm} title="Kink & BDSM-aware counselling">
                I bring significant expertise in kink and BDSM, including an understanding of why it may matter in
                a person’s life and the different meanings it can carry. You can talk about power, consent, desire
                and relationships without awkwardness or automatic judgement, including when things have gone
                seriously wrong.
              </InclusiveTopic>
              <InclusiveTopic to={publicRoutePaths.enmPolyamory} title="Ethical non-monogamy & polyamory counselling">
                I bring specialist knowledge of ENM and polyamory, including the different ways people build
                relationships, commitments and families. You can talk about agreements, jealousy, changing
                relationships, different needs and difficult decisions without monogamy being treated as the
                inevitable answer.
              </InclusiveTopic>
              <InclusiveTopic to={publicRoutePaths.lgbtqia} title="LGBTQIA+ affirming counselling">
                I offer LGBTQIA+ affirming counselling that takes sexuality, gender, identity and relationships
                seriously. You can talk about what is difficult, what is changing and what matters to you without
                your identity being treated as the problem or used to explain everything.
              </InclusiveTopic>
            </ul>

            <Link className="site-button home-inclusive__hub-link" to={publicRoutePaths.inclusion}>
              <span>Read about inclusive practice</span>
              <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
            </Link>
          </nav>
        </Container>
      </section>

      <ContactInvitation />
    </main>
  );
}
