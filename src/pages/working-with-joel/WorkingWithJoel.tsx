import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import BroadTabPanel from "./BroadTabPanel";
import ContactInvitation from "../../design-system/components/ContactInvitation";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import "./working-with-joel.css";

const portraitSrc = "/joel-griffiths-working-with-joel-portrait.jpg";

type EmphasisCopy = {
  before: string;
  emphasis: string;
  after: string;
};

type IntroductionPortrait = {
  imageSrc: string;
  alt: string;
  ariaLabel: string;
  name: string;
  qualification: string;
};

type WorkingHeroContent = {
  eyebrow: string;
  statement: EmphasisCopy;
  contactLink: {
    href: string;
    label: string;
  };
  credentialsAriaLabel: string;
  credentials: string[];
};

type IntroductionContent = {
  portrait: IntroductionPortrait;
  title: string;
  paragraphs: string[];
};

type ApproachItem = {
  title: string;
  details: string[];
};

type ApproachContent = {
  title: string;
  overview: string[];
  items: ApproachItem[];
};

type FocusItem = {
  title: string;
  body: string;
};

type FocusContent = {
  title: string;
  itemsAriaLabel: string;
  items: FocusItem[];
  closingItem: FocusItem;
};

type WorkingWithJoelPageContent = {
  title: string;
  meta: string;
  hero: WorkingHeroContent;
  introduction: IntroductionContent;
  approach: ApproachContent;
  focus: FocusContent;
};

const pageMetadata = getRouteMetadata(publicRoutePaths.workingWithJoel);

const pageContent: WorkingWithJoelPageContent = {
  title: pageMetadata.title,
  meta: pageMetadata.description,
  hero: {
    eyebrow: "Joel Griffiths, Psychodynamic Counsellor",
    statement: {
      before: "A little ",
      emphasis: "about me",
      after: " and my approach.",
    },
    contactLink: {
      href: publicRoutePaths.contact,
      label: "Get in touch",
    },
    credentialsAriaLabel: "Joel Griffiths credentials and practice details",
    credentials: [
      "GradDip. Counselling and Psychotherapy",
      "ACA Registered",
      "Kink & ENM informed",
      "LGBTQIA+ affirming",
    ],
  },
  introduction: {
    portrait: {
      imageSrc: portraitSrc,
      alt: "Joel Griffiths",
      ariaLabel: "About Joel Griffiths",
      name: "Joel Griffiths",
      qualification: "GradDip. Counselling and Psychotherapy",
    },
    title: "Introducing Joel",
    paragraphs: [
      "I’m Joel Griffiths, the counsellor behind Vive Counselling. I’m ACA-registered, based in Perth, and work online with adults across Australia.",
      "Counselling is my second career. I changed direction because I’m passionate about mental health and wanted to work with adults dealing with anxiety, low mood, trauma, shame, self-criticism, relationship difficulties, or concerns around sex and intimacy. General counselling remains a central part of my practice.",
      "My specialist interests grew from seeing that people in kink, LGBTQIA+, non-monogamous and sex-work communities did not always have the same access to counselling. I heard from people living with relational or sexual trauma who had trouble finding a therapist they felt they could talk to. Some had avoided therapy. Others had tried and come away feeling misunderstood, judged or pathologised. I wanted to provide a place where people could be taken seriously without the rest of their lives being treated as the problem.",
    ],
  },
  approach: {
    title: "How I work",
    overview: ["My work is psychodynamic and attachment-informed, held within an integrative frame. In practice, that means looking beneath the immediate problem to what shaped it, what purpose it has served, and how it now shows up in relationships, work, shame, desire, anger, and the session itself.",
"The work balances what feels immediate and pressing with developing a clearer, more honest understanding of yourself. Some sessions may be about untangling something happening right now. Others may slow down around the way you respond, withdraw, overthink, accommodate, protect yourself, or lose contact with what you want."    ],
    items: [
      {
        title: "Psychodynamic",
        details: [
"Psychodynamic work pays attention to the parts of experience that are active but not always obvious. These can include old conflicts, defences, shame, desire, anger, avoidance, and familiar forms of coping that keep recurring even when they no longer fit.",       

"The work is not about forcing a tidy explanation onto your life. It is about understanding what sits beneath the visible problem, including the feelings, protections, and expectations that can operate unconsciously and shape how you relate to yourself, to other people, and to the work between us."        ],
      },
      {
        title: "Attachment",
        details: [
"Attachment work looks at how you learned to manage closeness, distance, dependence, trust, and self-protection. These early lessons can keep shaping adult relationships, often through strategies that once helped you stay safe or connected, but now create strain.",
"This can include how you manage conflict, jealousy, rupture, repair, need, withdrawal, people-pleasing, or the fear of being too much. The point is to understand the strategy before trying to change the strategy."        ],
      },
      {
        title: "Integrative",
        details: [
"Integrative counselling recognises that people are complicated and no single theory explains everything. A problem may involve old relational learning, current stress, shame, grief, desire, avoidance, nervous system responses, identity, or the reality of the situation you are living inside.",
"Working integratively means we can move between these levels without losing the thread. I may draw on psychodynamic, attachment, trauma-informed, relational, practical, or skills-based ideas, but the focus stays on what is useful for understanding you and supporting meaningful change."        ],
      },
    ],
  },
  focus: {
    title: "Some of the issues I work with",
    itemsAriaLabel: "Examples of what people bring to counselling",
    items: [
      {
        title: "Anxiety, panic & overwhelm",
        body:
          "Worry, dread, overthinking, shutdown, physical tension, irritability, or feeling unable to switch off.",
      },
      {
        title: "Depression & low mood",
        body:
          "Flatness, numbness, hopelessness, exhaustion, loss of interest, or not feeling much like yourself.",
      },
      {
        title: "Trauma & CPTSD",
        body:
          "Past experiences, abuse, dissociation, hypervigilance, numbness, or memories that still feel active.",
      },
      {
        title: "Shame & self-criticism",
        body:
          "Feeling wrong, too much, not enough, exposed, constantly at fault, or unable to be at ease with yourself.",
      },
      {
        title: "Perfectionism",
        body:
          "High standards, fear of mistakes, procrastination, over-responsibility, or never being able to rest.",
      },
      {
        title: "Relationships & attachment",
        body:
          "Conflict, distance, jealousy, trust, people-pleasing, fear of closeness, or repeating the same painful pattern.",
      },
      {
        title: "Sex, intimacy & desire",
        body:
          "Desire, avoidance, shame, boundaries, sexual confidence, intimacy, or things that feel hard to say out loud.",
      },
      {
        title: "Kink & BDSM",
        body:
          "Power exchange, dynamics, consent, shame, conflict, secrecy, or kink as one part of ordinary life.",
      },
      {
        title: "Polyamory & ENM",
        body:
          "Agreements, jealousy, comparison, disclosure, boundaries, repair, breakups, or relationship strain.",
      },
    ],
    closingItem: {
      title: "Something else?",
      body:
        "Sometimes what's going on doesn't quite match any of these. It may be more specific, a bit of a mix, or just difficult to explain.",
    },
  },
};

function WorkingHeroSection({ hero }: { hero: WorkingHeroContent }) {
  return (
    <section className="site-hero site-hero-surface working-with-joel-page__hero">
      <Container className="working-with-joel-page__hero-layout">
        <div>
          <HeroIntro heading="eyebrow" eyebrow={hero.eyebrow}>
            {hero.statement.before}
            <em>{hero.statement.emphasis}</em>
            <br />
            {hero.statement.after}
          </HeroIntro>

          <Link className="site-arrow-link working-with-joel-page__hero-action" to={hero.contactLink.href} data-visit-section="joel_opening">
            <span>{hero.contactLink.label}</span>
            <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
          </Link>
        </div>
        <CredentialsList items={hero.credentials} ariaLabel={hero.credentialsAriaLabel} />
      </Container>
    </section>
  );
}

function CredentialsList({ items, ariaLabel }: { items: string[]; ariaLabel: string }) {
  return (
    <ul className="working-with-joel-page__hero-credentials" aria-label={ariaLabel}>
      {items.map((credential) => (
        <li key={credential}>{credential}</li>
      ))}
    </ul>
  );
}

function IntroductionSection({ introduction }: { introduction: IntroductionContent }) {
  return (
    <section
      className="site-section site-surface-warm"
      aria-labelledby="working-with-joel-intro-title"
    >
      <Container className="working-with-joel-page__intro-layout">
        <div className="working-with-joel-page__intro-copy">
          <article className="working-with-joel-page__intro-panel">
            <h2 className="site-section-title" id="working-with-joel-intro-title" data-visit-section="joel_intro">{introduction.title}</h2>
            {introduction.paragraphs.map((paragraph, index) => (
              <p
                className={index === 0 ? "site-reading site-reading--lead" : "site-reading"}
                key={paragraph}
              >
                {paragraph}
              </p>
            ))}
          </article>
        </div>

        <div className="working-with-joel-page__intro-media">
          <PortraitNote portrait={introduction.portrait} />
        </div>
      </Container>
    </section>
  );
}

function PortraitNote({ portrait }: { portrait: IntroductionPortrait }) {
  return (
    <figure
      className="working-with-joel-page__intro-note site-portrait"
      aria-label={portrait.ariaLabel}
    >
      <div className="working-with-joel-page__portrait-frame site-portrait__frame">
        <img src={portrait.imageSrc} alt={portrait.alt} loading="lazy" decoding="async" />
      </div>
      <figcaption className="working-with-joel-page__intro-note-details site-portrait__footer">
        <strong>{portrait.name}</strong>
        <span>{portrait.qualification}</span>
      </figcaption>
    </figure>
  );
}

function ApproachSection({ approach }: { approach: ApproachContent }) {
  const tabItems = approach.items.map((item) => ({
    title: item.title,
    content: item.details.map((paragraph) => (
      <p className="site-reading" key={paragraph}>
        {paragraph}
      </p>
    )),
  }));

  return (
    <section className="site-section site-surface-paper" aria-labelledby="working-approach-title">
      <Container className="working-approach">
        <div className="working-approach__intro">
          <h2 className="working-with-joel-page__section-title site-section-title" id="working-approach-title" data-visit-section="joel_approach">
            {approach.title}
          </h2>
          <div className="working-approach__overview">
            {approach.overview.map((paragraph) => (
              <p className="site-reading" key={paragraph}>
                {paragraph}
              </p>
            ))}
          </div>
        </div>

        <BroadTabPanel ariaLabel="Counselling approach" items={tabItems} />
      </Container>
    </section>
  );
}

function FocusSection({ focus }: { focus: FocusContent }) {
  const focusItems = [...focus.items, focus.closingItem];

  return (
    <section className="site-section site-surface-dark" aria-labelledby="issues-i-work-with">
      <Container className="working-topics__layout">
        <div className="working-topics__header">
          <h2 className="working-with-joel-page__section-title site-section-title" id="issues-i-work-with" data-visit-section="joel_topics" tabIndex={-1}>
            {focus.title}
          </h2>
        </div>

        <div className="working-topics__panel">
          <ul className="working-topics__list" aria-label={focus.itemsAriaLabel}>
            {focusItems.map((item, index) => {
              const isClosingItem = index === focusItems.length - 1;

              return <FocusTopicItem item={item} isClosingItem={isClosingItem} key={item.title} />;
            })}
          </ul>
        </div>
      </Container>
    </section>
  );
}

function FocusTopicItem({
  item,
  isClosingItem,
}: {
  item: FocusItem;
  isClosingItem: boolean;
}) {
  const itemClassName = isClosingItem
    ? "working-topics__item working-topics__item--closing site-surface-light"
    : "working-topics__item";

  return (
    <li className={itemClassName}>
      <h3 className="working-topics__item-title">{item.title}</h3>
      <p className="working-topics__item-body">{item.body}</p>
    </li>
  );
}

export default function WorkingWithJoel() {
  const { hero, introduction, approach, focus } = pageContent;

  useDocumentMetadata(pageContent.title, pageContent.meta);

  return (
    <main className="site-page working-with-joel-page">
      <WorkingHeroSection hero={hero} />
      <IntroductionSection introduction={introduction} />
      <ApproachSection approach={approach} />
      <FocusSection focus={focus} />
      <ContactInvitation />
    </main>
  );
}
