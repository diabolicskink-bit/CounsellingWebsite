import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Container from "../../components/Container";
import ContactInvitation from "../../components/ContactInvitation";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { articleMetadata, getArticlePath } from "../../content/articles/manifest";
import "./specialist-sections.css";
import "./kink-bdsm.css";
import SpecialistCounsellingHero from "./SpecialistCounsellingHero";

type TitledText = {
  title: string;
  body: string;
};

/** A run of the example sentence; an edited run shows what was said instead of the real words. */
type ExampleRun = {
  text: string;
  editedTo?: string;
};

type BringCard = {
  id: string;
  tone: "light" | "sage" | "dark";
  heading: string;
  position?: string;
  situations: TitledText[];
};

type Question = {
  question: string;
  answer: string;
};

type ReadingLink = {
  href: string;
  title: string;
  description: string;
};

const pageMetadata = getRouteMetadata(publicRoutePaths.kinkBdsm);
const kinkArticle = articleMetadata.find((article) => article.slug === "kink-aware-therapy");

const readingLinks: ReadingLink[] = [
  ...(kinkArticle
    ? [
        {
          href: getArticlePath(kinkArticle.slug),
          title: kinkArticle.title,
          description:
            "An article on research into kink and mental health, shame and stigma, and talking about consent and harm in therapy.",
        },
      ]
    : []),
  {
    href: publicRoutePaths.workingWithJoel,
    title: "Working with Joel",
    description: "My background, qualifications and how I work in counselling.",
  },
];

const pageContent = {
  hero: {
    eyebrow: "Kink and BDSM-aware counselling and therapy",
    title: (
      <>
        Regular therapy for <em>kinky people.</em>
      </>
    ),
  },
  introduction: {
    heading: "From inside the community.",
    standfirst:
      "I’m Joel Griffiths, a counsellor based in Perth and part of the local kink community. I work online with adults across Australia.",
    body: [
      "Being part of the community, including performing shibari, means I already know the language, the etiquette and the kinds of relationships people build, and why kink can matter so much. You won’t need to explain what a scene, a collar or a switch is before we can get to what’s actually going on.",
      "That lived experience sits alongside my training in counselling and psychotherapy, and I’ve written in depth about the research on kink, mental health and therapy.",
    ],
    portrait: {
      src: "/joel-griffiths-homepage-portrait.jpg",
      alt: "Joel Griffiths",
      width: 744,
      height: 1123,
    },
  },
  regular: {
    heading: "What “regular therapy” means.",
    lead:
      "You might be anxious, worn out or grieving. A relationship might be ending, work might be grinding you down, or you keep ending up in the same place without knowing why. Kinky people deal with the same things as everyone else, and that’s often what brings them to therapy.",
    editing:
      "What can make it harder is the editing. Maybe you’ve turned your Dom into “my partner” for a therapist, called a play party “a night out”, or left out the part of your week that actually mattered. It’s tiring to keep up, and it means you only ever get help with part of your life.",
    turn: "You don’t need to do that here.",
    close:
      "Your relationships, your community and the things you enjoy can simply be part of the conversation, in your own words. And if kink has nothing to do with what’s going on, I won’t go looking for it.",
    example: {
      label: "The edited version",
      runs: [
        { text: "My Dom", editedTo: "My partner" },
        { text: " and I argued after " },
        { text: "a play party", editedTo: "a night out" },
        { text: ", and I haven’t slept properly since." },
      ] satisfies ExampleRun[],
    },
  },
  bring: {
    heading: "What you can bring",
    introduction:
      "These are examples, not a checklist, and your situation doesn’t have to fit neatly into any of them.",
    cards: [
      {
        id: "desire",
        tone: "light",
        heading: "Desire and identity",
        situations: [
          {
            title: "Enjoying it and feeling conflicted",
            body:
              "You might enjoy a fetish, or being dominant or submissive, and still wonder what that says about you. There’s room to talk about what you enjoy, not only the doubt or shame that can come with it.",
          },
          {
            title: "An interest you haven’t explored",
            body:
              "Perhaps you’ve had a fantasy or interest for a long time without doing anything about it. You can explore what it means to you without deciding it has to become something you do or part of who you are.",
          },
          {
            title: "Keeping it private",
            body:
              "Kink may be a part of your life that work, family or friends don’t know about. You might want to think through who to tell, or what you’d do if someone found out.",
          },
          {
            title: "Telling a partner",
            body:
              "You may want to tell a partner about a desire and be unsure how much to say, how to raise it or what happens if they don’t share it. Or a partner may have told you about theirs, and you’re working out how you feel.",
          },
        ],
      },
      {
        id: "dynamics",
        tone: "sage",
        heading: "Dynamics and relationships",
        situations: [
          {
            title: "When a dynamic ends",
            body:
              "The end of a D/s relationship or a long play partnership can mean losing a role, daily routines and rituals, and sometimes friendships or a place in the community. Those losses can be hard to explain to people who don’t know what the dynamic involved.",
          },
          {
            title: "Changing a role or limit",
            body:
              "A role, limit or protocol that once suited you may not fit any more. Wanting to change it can be hard to raise when so much of the relationship has been built around it.",
          },
          {
            title: "Wanting different things",
            body:
              "Partners can want different things from power exchange. Sometimes one person’s interests change, and a dynamic you shared no longer works the way it did. You can come on your own or together.",
          },
          {
            title: "After a scene",
            body:
              "A scene you wanted can still be followed by drop or feelings you didn’t expect. You might want to understand those reactions, or work out what you and a partner need from aftercare.",
          },
        ],
      },
      {
        id: "harm",
        tone: "dark",
        heading: "When something went wrong",
        position: "I won’t treat kink as the cause of what happened, or as a reason to dismiss it.",
        situations: [
          {
            title: "Pressure in a relationship you wanted",
            body:
              "You may have wanted a submissive relationship and still need to talk about pressure, a limit that was pushed or a boundary that was crossed. You might still value parts of that relationship, or submission itself. That doesn’t make what happened any less serious.",
          },
          {
            title: "Not sure what to call it",
            body:
              "Something you agreed to may have felt wrong at the time, or only later. You don’t need to have decided what to call it before getting in touch.",
          },
          {
            title: "When it affects your community",
            body:
              "When harm happens within a community, it can also affect friendships, events and places where you felt you belonged. That loss can be part of what we talk about.",
          },
        ],
      },
    ] satisfies BringCard[],
  },
  questions: {
    heading: "Questions",
    items: [
      {
        question: "What if we already know each other through the community?",
        answer:
          "If we know each other through Perth’s kink community, I won’t be able to be your counsellor. If we’ve only crossed paths briefly and you’re not sure whether that counts, get in touch and we can work it out. If we can’t work together, I can refer you to another counsellor.",
      },
      {
        question: "Can a partner, or partners, come too?",
        answer:
          "Yes. I see individuals, couples and relationships involving more than two people. Fees for individual and couples sessions are below. For more than two people, send an enquiry.",
      },
      {
        question: "I’m not part of any community. Is this still for me?",
        answer:
          "Yes. Plenty of people never go to a munch or a play party. A private interest, a fantasy you’ve never acted on or something you share with one partner is just as welcome here.",
      },
      {
        question: "I’ve had a bad experience with a therapist before. Why would this be different?",
        answer:
          "You don’t have to take a website’s word for it. You can ask me direct questions, tell me what went wrong last time and take your time deciding what to share. The free 15-minute consult is a good place to start.",
      },
    ] satisfies Question[],
    reading: {
      heading: "Further reading",
      links: readingLinks,
    },
  },
};

export default function KinkBdsmCounselling() {
  useDocumentMetadata(pageMetadata.title, pageMetadata.description);
  const { hero, introduction, regular, bring, questions } = pageContent;

  return (
    <main className="site-page kink-page">
      <SpecialistCounsellingHero eyebrow={hero.eyebrow} title={hero.title} />

      <section className="site-section-warm" aria-labelledby="kink-introduction-heading">
        <Container className="kink-page__introduction">
          <figure className="kink-page__portrait">
            <div className="kink-page__portrait-frame">
              <img
                src={introduction.portrait.src}
                alt={introduction.portrait.alt}
                width={introduction.portrait.width}
                height={introduction.portrait.height}
                loading="lazy"
                decoding="async"
              />
            </div>
          </figure>

          <div className="kink-page__introduction-copy">
            <h2 className="specialist-title kink-page__introduction-title" id="kink-introduction-heading">
              {introduction.heading}
            </h2>
            <p className="kink-page__standfirst">{introduction.standfirst}</p>
            {introduction.body.map((paragraph) => (
              <p className="site-reading" key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </Container>
      </section>

      <section className="specialist-section-sage" aria-labelledby="kink-regular-heading">
        <Container className="kink-page__regular-layout">
          <h2 className="specialist-title kink-page__regular-title" id="kink-regular-heading">
            {regular.heading}
          </h2>
          <p className="kink-page__standfirst kink-page__regular-lead">{regular.lead}</p>
          <p className="kink-page__regular-text kink-page__regular-editing">{regular.editing}</p>

          {/* Illustrates the paragraph beside it: the real words struck out, the euphemisms written in. */}
          <figure className="kink-page__example" aria-hidden="true">
            <figcaption className="kink-page__example-label">{regular.example.label}</figcaption>
            <p className="kink-page__example-sentence">
              {regular.example.runs.map((run) =>
                run.editedTo ? (
                  <span className="kink-page__edit" key={run.text}>
                    <span className="kink-page__edit-original">{run.text}</span>
                    <span className="kink-page__edit-replacement">{run.editedTo}</span>
                  </span>
                ) : (
                  <span key={run.text}>{run.text}</span>
                ),
              )}
            </p>
          </figure>

          <p className="kink-page__regular-turn">{regular.turn}</p>
          <p className="kink-page__regular-text kink-page__regular-close">{regular.close}</p>
        </Container>
      </section>

      <section className="site-section-warm" aria-labelledby="kink-bring-heading">
        <Container>
          <div className="kink-page__bring-header">
            <h2 className="specialist-title kink-page__bring-title" id="kink-bring-heading">
              {bring.heading}
            </h2>
            <p className="site-reading">{bring.introduction}</p>
          </div>

          <div className="kink-page__deck">
            {bring.cards.map((card, cardIndex) => {
              const headingId = `kink-${card.id}-heading`;

              return (
                <div
                  className={`kink-page__card kink-page__card--${card.tone}`}
                  key={card.id}
                  role="group"
                  aria-labelledby={headingId}
                  style={{ "--kink-card-index": cardIndex } as CSSProperties}
                >
                  <div className="kink-page__card-surface">
                    <div className="kink-page__card-lead">
                      <h3 id={headingId}>{card.heading}</h3>
                      {card.position ? <p className="kink-page__card-position">{card.position}</p> : null}
                    </div>

                    <ul className="kink-page__card-situations">
                      {card.situations.map((situation) => (
                        <li key={situation.title}>
                          <h4>{situation.title}</h4>
                          <p className="site-reading">{situation.body}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="specialist-section-sage" aria-labelledby="kink-questions-heading">
        <Container className="kink-page__questions">
          <h2 className="specialist-title kink-page__questions-title" id="kink-questions-heading">
            {questions.heading}
          </h2>

          <div className="kink-page__question-list">
            {questions.items.map((item) => (
              <details className="kink-page__question" key={item.question}>
                <summary>
                  <span>{item.question}</span>
                  <span className="kink-page__question-marker" aria-hidden="true" />
                </summary>
                <p className="site-reading">{item.answer}</p>
              </details>
            ))}
          </div>

          <aside className="kink-page__reading" aria-labelledby="kink-reading-heading">
            <h2 className="kink-page__reading-title" id="kink-reading-heading">{questions.reading.heading}</h2>
            <ul className="kink-page__reading-list">
              {questions.reading.links.map((link) => (
                <li key={link.href}>
                  <Link className="kink-page__reading-link" to={link.href}>
                    <span className="kink-page__reading-link-text">
                      <span className="kink-page__reading-link-title">{link.title}</span>
                      <span className="kink-page__reading-link-description">{link.description}</span>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </Container>
      </section>

      <ContactInvitation />
    </main>
  );
}
