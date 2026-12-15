import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import ContactInvitation from "../../components/ContactInvitation";
import Container from "../../components/Container";
import { visitEventTypes } from "../../contracts/visitEventContract";
import { getRouteMetadata } from "../../data/routeMetadata";
import { publicRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { recordVisitEvent } from "../../tracking/visitEvents";
import "./home.css";

const homeMetadata = getRouteMetadata(publicRoutePaths.home);

// React 18 passes the lowercase attribute through to the browser.
const highPriorityImageAttributes = { fetchpriority: "high" } as const;

const counsellingTopics = [
  {
    title: "Anxiety and depression",
    description:
      "You might be exhausted from thinking through everything that could go wrong, or find it hard to care about things you used to enjoy. We can talk about when that started, what makes it worse and what helps you get through the day.",
  },
  {
    title: "Trauma and CPTSD",
    description:
      "Knowing that something is over doesn’t always stop you feeling as though it could happen again. I work with people who’ve experienced sexual trauma, a single traumatic event or repeated trauma. We can start with how it affects you now.",
  },
  {
    title: "Relationships, sex and intimacy",
    description:
      "You can come on your own or with a partner. We might look at how a small disagreement keeps turning into the same painful argument, what’s changed in your sex life or whether you want to stay together.",
  },
  {
    title: "Perfectionism and self-criticism",
    description:
      "When a small mistake is enough to keep you awake at night, getting things right can take up much of your day. We can look at the pressure you’re under to meet your own standards or keep other people happy, and how you treat yourself when you fall short.",
  },
];

const inclusiveTopics = [
  {
    title: "Kink and BDSM",
    description:
      "Talk about desire, power exchange, consent or a difficult experience with someone who understands kink.",
    href: publicRoutePaths.kinkBdsm,
  },
  {
    title: "ENM and polyamory",
    description:
      "We can talk through changing agreements, jealousy or what to do when partners want different things.",
    href: publicRoutePaths.enmPolyamory,
  },
  {
    title: "LGBTQIA+ affirming",
    description:
      "You decide how much we talk about your gender or sexuality and how it relates to what brought you here.",
    href: publicRoutePaths.lgbtqia,
  },
];

function HomeHero() {
  return (
    <section className="site-hero site-hero-surface home-hero" aria-labelledby="home-title">
      <Container className="home-hero__layout">
        <div className="home-hero__copy">
          <p className="site-hero__eyebrow">Online counselling across Australia</p>
          <h1 className="site-hero__statement" id="home-title">
            Counselling for the <span className="home-page__emphasis">life you live.</span>
          </h1>
          <p className="home-hero__intro site-reading">
            I’m Joel Griffiths, an ACA-registered counsellor based in Perth.
            I see adults individually and as couples for help with anxiety,
            depression, trauma and relationship difficulties.
          </p>
          <nav className="home-hero__actions" aria-label="Page actions" data-visit-section="home_intro">
            <Link
              className="home-hero__consult"
              to={`${publicRoutePaths.contact}#contact-start`}
              onClick={() => recordVisitEvent(visitEventTypes.consultCtaClicked, {})}
            >
              Request a free 15-minute consult
              <ArrowRight aria-hidden="true" size={19} />
            </Link>
            <Link className="home-link" to={publicRoutePaths.inclusion}>
              Inclusive counselling
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          </nav>
        </div>

        <div className="home-hero__portrait">
          <img
            src="/joel-griffiths-homepage-portrait.jpg"
            alt="Joel Griffiths"
            width="744"
            height="1122"
            decoding="async"
            {...highPriorityImageAttributes}
          />
        </div>
      </Container>
    </section>
  );
}

function AboutVive() {
  return (
    <section className="home-about site-section-warm" aria-labelledby="home-about-title">
      <Container className="home-about__layout">
        <div>
          <h2 className="home-heading" id="home-about-title" data-visit-section="home_about">
            How I can help
          </h2>
          <p className="site-reading site-reading--lead">
            You can start with something as specific as a conversation you
            keep replaying.
          </p>
          <p className="site-reading">
            Perhaps you meant to tell someone they’d hurt you and ended up
            reassuring them instead. We could explore why it felt so important
            to put them at ease, whether that’s a familiar role for you and
            what you’d have liked them to understand.
          </p>
          <Link className="home-link" to={publicRoutePaths.workingWithJoel}>
            Working with Joel
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
        <div className="home-about__topics">
          {counsellingTopics.map(({ title, description }) => (
            <details key={title}>
              <summary>
                {title}
                <Plus aria-hidden="true" size={24} strokeWidth={1.5} />
              </summary>
              <p className="site-reading">{description}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

function InclusivePractice() {
  return (
    <section className="home-inclusive" aria-labelledby="home-inclusive-title">
      <Container>
        <div className="home-inclusive__intro">
          <h2 className="home-heading" id="home-inclusive-title" data-visit-section="home_inclusive">
            Inclusive practice
          </h2>
          <p className="site-reading">
            I know from experience how much a therapist’s reaction can change
            what you’re willing to say next. You should be able to mention
            your relationships, sex work or a diagnosis without having to
            defend yourself.
          </p>
          <p className="site-reading">
            I offer LGBTQIA+ affirming counselling and bring specialist knowledge
            of kink, BDSM, ethical non-monogamy and polyamory. My work draws on
            my own experience in these communities.
          </p>
          <Link className="home-link" to={publicRoutePaths.inclusion}>
            More about inclusive counselling
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
        <nav className="home-inclusive__topics" aria-label="Inclusive counselling topics">
          {inclusiveTopics.map(({ href, title, description }) => (
            <Link key={href} to={href} className="home-inclusive__topic">
              <h3>{title}</h3>
              <ArrowRight aria-hidden="true" size={24} strokeWidth={1.5} />
              <p className="site-reading">{description}</p>
            </Link>
          ))}
        </nav>
      </Container>
    </section>
  );
}

export default function Home() {
  useDocumentMetadata(homeMetadata.title, homeMetadata.description);

  return (
    <main className="site-page home-page">
      <HomeHero />
      <AboutVive />
      <InclusivePractice />
      <ContactInvitation />
    </main>
  );
}
