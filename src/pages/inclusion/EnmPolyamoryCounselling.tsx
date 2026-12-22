import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Container from "../../components/Container";
import ContactInvitation from "../../components/ContactInvitation";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { articleMetadata, getArticlePath } from "../../content/articles/manifest";
import "./specialist-sections.css";
import "./enm-polyamory.css";
import SpecialistCounsellingHero from "./SpecialistCounsellingHero";

type TitledText = {
  title: string;
  body: string;
};

/** One way of coming to therapy: on your own, as a couple, or with more of a polycule. */
type Arrangement = {
  id: string;
  label: string;
  caption: string;
  constellation: Constellation;
  heading: string;
  introduction: string;
  situations: TitledText[];
  sessions: ReactNode;
};

/** People drawn as circles and the relationships between them, in a 120 × 64 viewBox. */
type Constellation = {
  people: Array<[x: number, y: number]>;
  links: Array<[from: number, to: number]>;
};

type Question = {
  question: string;
  answer: ReactNode;
};

type ReadingLink = {
  href: string;
  title: string;
  description: string;
};

const pageMetadata = getRouteMetadata(publicRoutePaths.enmPolyamory);
const enmArticle = articleMetadata.find((article) => article.slug === "why-people-choose-ethical-non-monogamy");

// The page links to this article, so a missing entry should fail the prerendered build rather than
// quietly drop the link.
if (!enmArticle) {
  throw new Error("The ENM page links to the why-people-choose-ethical-non-monogamy article, which is missing from the manifest.");
}

const pageContent = {
  hero: {
    eyebrow: "Polyamory and ethical non-monogamy counselling and therapy",
    title: (
      <>
        <span>Every relationship,</span>{" "}
        <span>
          taken <em>seriously.</em>
        </span>
      </>
    ),
  },
  arrangements: {
    heading: "Who’s coming to therapy?",
    introduction:
      "Non-monogamy doesn’t come in one shape, and neither does therapy for it. Sessions are online, so it doesn’t matter where in Australia each of you lives.",
    options: [
      {
        id: "individual",
        label: "Just me",
        caption: "Individual counselling",
        constellation: { people: [[60, 32]], links: [] },
        heading: "Coming on your own",
        introduction:
          "Non-monogamy might be part of your life rather than the reason you’re here, and you want help with anxiety, burnout or grief from someone who won’t make it the topic. Or it might be the point: working out whether polyamory, an open relationship or something else suits you, and handling what it brings up.",
        situations: [
          { title: "Working out what you want", body: "Exploring what suits you, without being steered either way." },
          { title: "Jealousy and insecurity", body: "Understanding it, rather than treating it as proof something has to end." },
          { title: "Being the hinge", body: "Holding time and energy between partners who each need something from you." },
          { title: "Who to tell", body: "Family, friends or work, and what happens if someone finds out." },
        ],
        sessions: "Individual sessions are 50 minutes and $120.",
      },
      {
        id: "couple",
        label: "The two of us",
        caption: "Couples counselling",
        constellation: { people: [[38, 32], [82, 32]], links: [[0, 1]] },
        heading: "Coming as a couple",
        introduction:
          "Couples come to decide whether to open up, to renegotiate what they’ve agreed, or to find their footing again after something changed. Partners who aren’t in the room still count.",
        situations: [
          { title: "Opening up", body: "Deciding whether to open your relationship, and what you each want first." },
          { title: "Wanting different things", body: "When one of you is drawn to non-monogamy and the other isn’t." },
          { title: "Agreements", body: "Ones that no longer fit, were broken, or meant different things to each of you." },
          { title: "Closing or stepping back", body: "Without it being treated as either a failure or the right answer." },
        ],
        sessions: "Couples sessions are 50 minutes and $150.",
      },
      {
        id: "polycule",
        label: "Three or more",
        caption: "Triads and polycules",
        constellation: {
          people: [[24, 40], [56, 16], [64, 50], [96, 30]],
          links: [[0, 1], [1, 2], [0, 2], [2, 3]],
        },
        heading: "Coming together as a polycule",
        introduction:
          "Triads, polycules and metamours who share time, a home or a family sometimes need somewhere to talk it through with everyone involved, so that no one is only hearing about it second-hand.",
        situations: [
          { title: "Time and scheduling", body: "Sharing time fairly, and the calendar holding it all together." },
          { title: "Living together", body: "Homes, money, children and decisions that affect everyone." },
          { title: "Metamours", body: "Getting on, or not, with your partners’ partners." },
          { title: "When someone leaves", body: "A breakup that ripples through everyone, and grief others may not recognise." },
        ],
        sessions: (
          <>
            For three or more people, <Link to={publicRoutePaths.contact}>send an enquiry</Link> and we’ll work out
            the format before you book.
          </>
        ),
      },
    ] satisfies Arrangement[],
  },
  stance: {
    heading: "No side to take.",
    standfirst:
      "I’m Joel Griffiths, an ACA-registered counsellor based in Perth. I’ve lived in both monogamous and non-monogamous relationships, so I don’t treat either as the standard.",
    body: [
      "That matters, because non-monogamy is easy to get wrong in therapy. Jealousy gets taken as proof it isn’t working, a second partner becomes the explanation for everything, or the couple in the room is treated as the relationship and everyone else as a threat.",
      "It cuts both ways. If one of you would rather be monogamous, that counts just as much. My job isn’t to decide which structure wins. It’s to understand what each of you wants and what’s actually happening.",
      "I’m also part of Perth’s non-monogamy community, so you won’t need to explain nesting partners, metamours or kitchen-table arrangements before we get to what matters.",
    ],
    close: "Every relationship you mention counts, including the ones that aren’t in the room.",
    portrait: {
      src: "/joel-griffiths-enm-polyamory-portrait.jpg",
      alt: "Joel Griffiths",
      width: 600,
      height: 690,
    },
  },
  questions: {
    heading: "Questions",
    items: [
      {
        question: "Do we all need to come?",
        answer:
          "No. Some people come on their own, some as a couple and some with more of their polycule, and that can change as things move along. We can talk about what makes sense before you book.",
      },
      {
        question: "Will you take sides?",
        answer:
          "No. When more than one of you comes, I won’t side with the longest relationship, the person who booked or whoever wants non-monogamy more. Each of you needs to be able to say what’s true for you.",
      },
      {
        question: "I’m not non-monogamous. Is this still for me?",
        answer:
          "Yes. You might be curious, unsure or deciding it isn’t for you. Partners of non-monogamous people are welcome too, whatever you want for yourself.",
      },
      {
        question: "What if we already know each other through the community?",
        answer:
          "If we know each other through Perth’s non-monogamy or kink communities, I won’t be able to be your counsellor. If we’ve only crossed paths briefly and you’re not sure whether that counts, get in touch and we can work it out. If we can’t work together, I can refer you to another counsellor.",
      },
      {
        question: "A therapist told me non-monogamy was the problem. Why would this be different?",
        answer:
          "You don’t have to take a website’s word for it. You can ask me direct questions, tell me what happened last time and take your time deciding what to share. The free 15-minute consult is a good place to start.",
      },
    ] satisfies Question[],
    reading: {
      heading: "Further reading",
      links: [
        {
          href: getArticlePath(enmArticle.slug),
          title: enmArticle.title,
          description: "An article on what draws people to non-monogamy, and what can make it hard to ask for.",
        },
        {
          href: publicRoutePaths.workingWithJoel,
          title: "Working with Joel",
          description: "My background, qualifications and how I work in counselling.",
        },
      ] satisfies ReadingLink[],
    },
  },
};

export default function EnmPolyamoryCounselling() {
  useDocumentMetadata(pageMetadata.title, pageMetadata.description);
  const { hero, arrangements, stance, questions } = pageContent;

  return (
    <main className="site-page enm-page">
      <SpecialistCounsellingHero eyebrow={hero.eyebrow} title={hero.title} />

      <section className="site-section-warm" aria-labelledby="enm-arrangements-heading">
        <Container>
          <div className="enm-page__arrangements-header">
            <h2 className="specialist-title enm-page__arrangements-title" id="enm-arrangements-heading">
              {arrangements.heading}
            </h2>
            <p className="site-reading">{arrangements.introduction}</p>
          </div>

          {/* A native radio group: choosing an option shows its panel through CSS, so it works before and
              without hydration, and every panel stays in the prerendered HTML. */}
          <div className="enm-page__arrangements">
            <div className="enm-page__options" role="radiogroup" aria-labelledby="enm-arrangements-heading">
              {arrangements.options.map((option, optionIndex) => (
                <label className="enm-page__option" key={option.id}>
                  <input
                    className="enm-page__option-input"
                    type="radio"
                    name="enm-arrangement"
                    value={option.id}
                    defaultChecked={optionIndex === 0}
                    aria-controls={`enm-arrangement-${option.id}`}
                  />
                  <ConstellationMark constellation={option.constellation} />
                  <span className="enm-page__option-label">{option.label}</span>
                  <span className="enm-page__option-caption">{option.caption}</span>
                </label>
              ))}
            </div>

            {arrangements.options.map((option) => (
              <div
                className="enm-page__arrangement"
                data-arrangement={option.id}
                id={`enm-arrangement-${option.id}`}
                key={option.id}
              >
                <div className="enm-page__arrangement-lead">
                  <h3>{option.heading}</h3>
                  <p className="site-reading">{option.introduction}</p>
                  <p className="enm-page__arrangement-sessions">{option.sessions}</p>
                </div>

                <ul className="enm-page__arrangement-situations">
                  {option.situations.map((situation) => (
                    <li key={situation.title}>
                      <h4>{situation.title}</h4>
                      <p>{situation.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="specialist-section-sage" aria-labelledby="enm-stance-heading">
        <Container className="enm-page__stance">
          <figure className="enm-page__portrait">
            <div className="enm-page__portrait-frame">
              <img
                src={stance.portrait.src}
                alt={stance.portrait.alt}
                width={stance.portrait.width}
                height={stance.portrait.height}
                decoding="async"
              />
            </div>
          </figure>

          <div className="enm-page__stance-copy">
            <h2 className="specialist-title enm-page__stance-title" id="enm-stance-heading">
              {stance.heading}
            </h2>
            <p className="enm-page__standfirst">{stance.standfirst}</p>
            {stance.body.map((paragraph) => (
              <p className="site-reading" key={paragraph}>{paragraph}</p>
            ))}
            <p className="enm-page__standfirst enm-page__stance-close">{stance.close}</p>
          </div>
        </Container>
      </section>

      <section className="site-section-warm" aria-labelledby="enm-questions-heading">
        <Container className="enm-page__questions">
          <h2 className="specialist-title enm-page__questions-title" id="enm-questions-heading">
            {questions.heading}
          </h2>

          <div className="enm-page__question-list">
            {questions.items.map((item) => (
              <details className="enm-page__question" key={item.question}>
                <summary>
                  <span>{item.question}</span>
                  <span className="enm-page__question-marker" aria-hidden="true" />
                </summary>
                <p className="site-reading">{item.answer}</p>
              </details>
            ))}
          </div>

          <aside className="enm-page__reading" aria-labelledby="enm-reading-heading">
            <h2 className="enm-page__reading-title" id="enm-reading-heading">{questions.reading.heading}</h2>
            <ul className="enm-page__reading-list">
              {questions.reading.links.map((link) => (
                <li key={link.href}>
                  <Link className="enm-page__reading-link" to={link.href}>
                    <span className="enm-page__reading-link-text">
                      <span className="enm-page__reading-link-title">{link.title}</span>
                      <span className="enm-page__reading-link-description">{link.description}</span>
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

/** A small drawing of who is coming: one person, a couple, or a polycule. */
function ConstellationMark({ constellation }: { constellation: Constellation }) {
  return (
    <svg className="enm-page__constellation" viewBox="0 0 120 64" aria-hidden="true">
      {constellation.links.map(([from, to]) => {
        const [x1, y1] = constellation.people[from];
        const [x2, y2] = constellation.people[to];

        return <line key={`${from}-${to}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {constellation.people.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={8} />
      ))}
    </svg>
  );
}
