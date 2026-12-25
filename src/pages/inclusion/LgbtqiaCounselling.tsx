import Container from "../../design-system/Container";
import ContactInvitation from "../../design-system/ContactInvitation";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import "./specialist-sections.css";
import "./lgbtqia.css";
import SpecialistCounsellingHero from "./SpecialistCounsellingHero";

const pageMetadata = getRouteMetadata(publicRoutePaths.lgbtqia);

const pageContent = {
  hero: {
    eyebrow: "LGBTQIA+ affirming counselling and therapy",
    title: (
      <>
        <span>Who you are</span>{" "}
        <span>
          is <em>not up for debate.</em>
        </span>
      </>
    ),
  },
  recognition: {
    heading: "Where does sexuality or gender fit?",
    items: [
      {
        title: "It may be the question.",
        body:
          "You may be finding words for your sexuality or gender, thinking about coming out, or looking again at something you thought was settled. You can also be clear about who you are and still be unsure what to do next.",
      },
      {
        title: "It may be the context.",
        body:
          "An important relationship has changed, or family, faith or community has become harder to remain part of. The work can stay with the conflict, loss or choices involved without treating sexuality or gender as the problem.",
      },
      {
        title: "It may barely matter.",
        body:
          "You may want help with anxiety, grief, burnout or trouble in a relationship. Sexuality or gender does not need to become the subject simply because it is part of your life.",
      },
    ],
  },
  assumptions: {
    heading: "You are not there to manage the therapist.",
    introduction:
      "Counselling can stay with what is happening in your life. You should not have to debate who you are, explain the basics or work around a counsellor’s discomfort.",
    examplesHeading: "What that can look like",
    examples: [
      "Arguing against assumptions about your sexuality based on your current partner.",
      "Explaining why asexuality is not a symptom or a problem to solve.",
      "Keeping the conversation going when sexuality or gender makes them uncomfortable.",
    ],
  },
  disclosure: {
    heading: "Who to tell, and when",
    position: "More disclosure is not automatically the goal.",
    body: [
      "Being open may make sense in one part of your life and carry real risk in another. What is safe or useful can differ across relationships, family, work, faith and community.",
      "You can think through whether, when and how to tell someone, and what each choice might change. Questioning or trying out language does not require a conclusion on a timetable.",
      "I will not assume what should happen with family, faith, culture or community. Separation and reconciliation are not measures of progress.",
    ],
  },
};

export default function LgbtqiaCounselling() {
  useDocumentMetadata(pageMetadata.title, pageMetadata.description);
  const { hero, recognition, assumptions, disclosure } = pageContent;

  return (
    <main className="site-page lgbtqia-page">
      <SpecialistCounsellingHero eyebrow={hero.eyebrow} title={hero.title} />

      <section
        className="lgbtqia-page__recognition site-section-warm"
        aria-labelledby="lgbtqia-recognition-heading"
      >
        <Container>
          <h2 className="site-section-title lgbtqia-page__recognition-title" id="lgbtqia-recognition-heading">
            {recognition.heading}
          </h2>

          <ol className="lgbtqia-page__recognition-list">
            {recognition.items.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p className="site-reading">{item.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section
        className="lgbtqia-page__assumptions site-section-sage"
        aria-labelledby="lgbtqia-assumptions-heading"
      >
        <Container className="lgbtqia-page__assumptions-layout">
          <div className="lgbtqia-page__assumptions-principle">
            <h2 className="site-section-title lgbtqia-page__assumptions-title" id="lgbtqia-assumptions-heading">
              {assumptions.heading}
            </h2>
            <p className="lgbtqia-page__assumptions-introduction site-reading">
              {assumptions.introduction}
            </p>
          </div>

          <aside
            className="lgbtqia-page__assumptions-examples"
            aria-labelledby="lgbtqia-assumptions-examples-label"
          >
            <p className="lgbtqia-page__assumptions-label" id="lgbtqia-assumptions-examples-label">
              {assumptions.examplesHeading}
            </p>
            <ul className="lgbtqia-page__assumptions-list">
              {assumptions.examples.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          </aside>
        </Container>
      </section>

      <section
        className="lgbtqia-page__disclosure specialist-section-dark"
        aria-labelledby="lgbtqia-disclosure-heading"
      >
        <Container className="specialist-split lgbtqia-page__disclosure-layout">
          <div className="lgbtqia-page__disclosure-lead">
            <h2 className="site-section-title lgbtqia-page__disclosure-title" id="lgbtqia-disclosure-heading">
              {disclosure.heading}
            </h2>
            <p className="lgbtqia-page__disclosure-position">{disclosure.position}</p>
          </div>

          <div className="lgbtqia-page__disclosure-copy">
            {disclosure.body.map((paragraph) => (
              <p className="site-reading" key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </Container>
      </section>

      <ContactInvitation />
    </main>
  );
}
