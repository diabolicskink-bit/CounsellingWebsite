import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import ContactInvitation from "../../design-system/components/ContactInvitation";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import "./home.css";

/* React 18 does not recognise `fetchPriority`, so it is spread in lowercase to
   reach the DOM as a passthrough attribute without a development warning. */
const highPriorityImageAttributes = { fetchpriority: "high" } as const;

type EmphasisCopy = {
  before: string;
  emphasis: string;
  after: string;
};

type HomeLink = {
  href: string;
  label: string;
};

type HomeInclusiveTopic = {
  title: string;
  description: string;
  href: string;
};

type HomePortrait = {
  imageSrc: string;
  alt: string;
};

type HomeHeroContent = {
  eyebrow: string;
  statement: EmphasisCopy;
  contactLink: HomeLink;
  inclusionLink: HomeLink;
};

type HomeAboutContent = {
  heading: EmphasisCopy;
  narrative: string[];
  link: HomeLink;
};

type HomeInclusiveContent = {
  heading: EmphasisCopy;
  copy: string;
  topicsAriaLabel: string;
  hub: HomeLink;
  topics: HomeInclusiveTopic[];
};

type HomePageContent = {
  hero: HomeHeroContent;
  portrait: HomePortrait;
  about: HomeAboutContent;
  inclusive: HomeInclusiveContent;
};

const homeMetadata = getRouteMetadata(publicRoutePaths.home);

const homePageContent: HomePageContent = {
  hero: {
    eyebrow: "Online Counselling and Therapy Across Australia",
    statement: {
      before: "Counselling for the ",
      emphasis: "life you live",
      after: ".",
    },
    contactLink: {
      href: publicRoutePaths.contact,
      label: "Get in touch",
    },
    inclusionLink: {
      href: publicRoutePaths.inclusion,
      label: "Inclusive counselling",
    },
  },
  portrait: {
    imageSrc: "/joel-griffiths-homepage-portrait.jpg",
    alt: "Joel Griffiths",
  },
  about: {
    heading: {
      before: "About ",
      emphasis: "Vive",
      after: "",
    },
    narrative: [
      "I’m Joel Griffiths, and Vive Counselling is my online practice for individuals and couples across Australia.",
      "Anxiety, depression, perfectionism and people-pleasing can make day-to-day life difficult. You may find it hard to switch off or hard to care, while much of your energy goes into getting things right and keeping other people happy. Counselling can help you understand these difficulties more clearly and look at what might need to change.",
      "Trauma can continue to shape daily life and relationships long after the danger itself has passed. I work with CPTSD, sexual trauma, and the effects of single or repeated traumatic experiences. Knowing that something is over does not always stop your mind or body responding as though it is still close.",
      "Relationships can become painful without love or care disappearing. You may be caught in the same argument, living with distance, dealing with damaged trust, or struggling with sex and intimacy. Counselling can help you understand what has become stuck and decide what needs to happen next.",
      "Alongside this broader work, I bring specialist knowledge of kink and BDSM, ENM and polyamory, and I offer LGBTQIA+ affirming counselling. I’m especially committed to working with people who may have struggled to find suitable therapy because their sexuality, gender, identity, relationships, sex work or diagnosis were misunderstood or treated as the problem.",
    ],
    link: {
      href: publicRoutePaths.workingWithJoel,
      label: "Working with Joel",
    },
  },
  inclusive: {
    heading: {
      before: "",
      emphasis: "Inclusive",
      after: " practice",
    },
    copy: "I bring specialist knowledge of kink and BDSM, ethical non-monogamy and polyamory, alongside LGBTQIA+ affirming counselling. I also bring extensive lived experience within these communities. I know personally what it is like to encounter the subtle reactions and signs of discomfort that can appear when talking about these parts of life, even in therapy.",
    topicsAriaLabel: "Inclusive practice topics",
    hub: {
      href: publicRoutePaths.inclusion,
      label: "Read about inclusive practice",
    },
    topics: [
      {
        title: "Kink & BDSM-aware counselling",
        description:
          "I bring significant expertise in kink and BDSM, including an understanding of why it may matter in a person’s life and the different meanings it can carry. You can talk about power, consent, desire and relationships without awkwardness or automatic judgement, including when things have gone seriously wrong.",
        href: publicRoutePaths.kinkBdsm,
      },
      {
        title: "Ethical non-monogamy & polyamory counselling",
        description:
          "I bring specialist knowledge of ENM and polyamory, including the different ways people build relationships, commitments and families. You can talk about agreements, jealousy, changing relationships, different needs and difficult decisions without monogamy being treated as the inevitable answer.",
        href: publicRoutePaths.enmPolyamory,
      },
      {
        title: "LGBTQIA+ affirming counselling",
        description:
          "I offer LGBTQIA+ affirming counselling that takes sexuality, gender, identity and relationships seriously. You can talk about what is difficult, what is changing and what matters to you without your identity being treated as the problem or used to explain everything.",
        href: publicRoutePaths.lgbtqia,
      },
    ],
  },
};

function EmphasisText({ copy, className }: { copy: EmphasisCopy; className?: string }) {
  return (
    <>
      {copy.before}
      <em className={className}>{copy.emphasis}</em>
      {copy.after}
    </>
  );
}

function ArrowLink({ link, className }: { link: HomeLink; className: string }) {
  return (
    <Link className={className} to={link.href}>
      <span>{link.label}</span>
      <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
    </Link>
  );
}

function HeroSection({ hero }: { hero: HomeHeroContent }) {
  return (
    <section className="site-hero site-hero-surface home-page__hero">
      <Container>
        <div className="home-page__hero-copy">
          <HeroIntro eyebrow={hero.eyebrow} heading="eyebrow">
            <EmphasisText copy={hero.statement} />
          </HeroIntro>

          <nav className="home-page__hero-actions site-arrow-links" aria-label="Page actions" data-visit-section="home_intro">
            <ArrowLink className="site-arrow-link" link={hero.contactLink} />
            <ArrowLink className="site-arrow-link" link={hero.inclusionLink} />
          </nav>
        </div>
      </Container>
    </section>
  );
}

function AboutSection({ about, portrait }: { about: HomeAboutContent; portrait: HomePortrait }) {
  return (
    <section className="home-about site-section site-surface-warm" aria-labelledby="home-about-title">
      <Container className="home-about__layout">
        <header className="home-about__masthead">
          <h2 className="home-about__heading site-section-title" id="home-about-title" data-visit-section="home_about">
            <EmphasisText copy={about.heading} className="home-page__emphasis" />
          </h2>
        </header>

        <div className="home-about__narrative">
          {about.narrative.map((paragraph, index) => (
            <p
              className={index === 0 ? "site-reading site-reading--lead" : "site-reading"}
              key={paragraph}
            >
              {paragraph}
            </p>
          ))}
        </div>

        <figure className="home-about__portrait site-portrait">
          <div className="home-about__portrait-frame site-portrait__frame">
            <img
              src={portrait.imageSrc}
              alt={portrait.alt}
              width="744"
              height="1122"
              decoding="async"
              {...highPriorityImageAttributes}
            />
          </div>
          <ArrowLink className="home-about__portrait-link site-portrait__footer" link={about.link} />
        </figure>
      </Container>
    </section>
  );
}

function InclusiveSection({ inclusive }: { inclusive: HomeInclusiveContent }) {
  return (
    <section className="home-inclusive site-section site-surface-dark" aria-labelledby="home-inclusive-title">
      <Container>
        <header className="home-inclusive__header">
          <h2 className="home-inclusive__heading site-section-title" id="home-inclusive-title" data-visit-section="home_inclusive">
            <EmphasisText copy={inclusive.heading} className="home-page__emphasis" />
          </h2>
          <p className="home-inclusive__copy site-reading">{inclusive.copy}</p>
        </header>

        <nav className="home-inclusive__index" aria-label={inclusive.topicsAriaLabel}>
          <ul className="home-inclusive__topics">
            {inclusive.topics.map((topic) => (
              <li key={topic.href}>
                <Link className="home-inclusive__topic" to={topic.href}>
                  <div className="home-inclusive__topic-copy">
                    <h3>{topic.title}</h3>
                    <p>{topic.description}</p>
                  </div>
                  <ArrowRight aria-hidden="true" className="site-arrow" size={26} strokeWidth={1.5} />
                </Link>
              </li>
            ))}
          </ul>

          <ArrowLink className="site-button home-inclusive__hub-link" link={inclusive.hub} />
        </nav>
      </Container>
    </section>
  );
}

export default function Home() {
  useDocumentMetadata(homeMetadata.title, homeMetadata.description);
  const { hero, portrait, about, inclusive } = homePageContent;

  return (
    <main className="site-page home-page">
      <HeroSection hero={hero} />
      <AboutSection about={about} portrait={portrait} />
      <InclusiveSection inclusive={inclusive} />
      <ContactInvitation />
    </main>
  );
}
