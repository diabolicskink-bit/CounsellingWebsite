import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getRouteMetadata, siteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import ContactInvitation from "../../design-system/components/ContactInvitation";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import ApproachTabs from "./ApproachTabs";
import "./working-with-joel.css";

const pageMetadata = getRouteMetadata(publicRoutePaths.workingWithJoel);
const { person } = siteMetadata;
const qualification = "GradDip. Counselling and Psychotherapy";

const topics = [
  {
    title: "Anxiety, panic & overwhelm",
    body: "Worry, dread, overthinking, shutdown, physical tension, irritability, or feeling unable to switch off.",
  },
  {
    title: "Depression & low mood",
    body: "Flatness, numbness, hopelessness, exhaustion, loss of interest, or not feeling much like yourself.",
  },
  {
    title: "Trauma & CPTSD",
    body: "Past experiences, abuse, dissociation, hypervigilance, numbness, or memories that still feel active.",
  },
  {
    title: "Shame & self-criticism",
    body: "Feeling wrong, too much, not enough, exposed, constantly at fault, or unable to be at ease with yourself.",
  },
  {
    title: "Perfectionism",
    body: "High standards, fear of mistakes, procrastination, over-responsibility, or never being able to rest.",
  },
  {
    title: "Relationships & attachment",
    body: "Conflict, distance, jealousy, trust, people-pleasing, fear of closeness, or repeating the same painful pattern.",
  },
  {
    title: "Sex, intimacy & desire",
    body: "Desire, avoidance, shame, boundaries, sexual confidence, intimacy, or things that feel hard to say out loud.",
  },
  {
    title: "Kink & BDSM",
    body: "Power exchange, dynamics, consent, shame, conflict, secrecy, or kink as one part of ordinary life.",
  },
  {
    title: "Polyamory & ENM",
    body: "Agreements, jealousy, comparison, disclosure, boundaries, repair, breakups, or relationship strain.",
  },
];

export default function WorkingWithJoel() {
  useDocumentMetadata(pageMetadata.title, pageMetadata.description);

  return (
    <main className="site-page working-with-joel-page">
      <section className="site-hero site-hero-surface working-hero">
        <Container className="working-hero__layout">
          <div>
            <HeroIntro heading="eyebrow" eyebrow="Joel Griffiths, Psychodynamic Counsellor">
              A little <em>about me</em>
              <br /> and my approach.
            </HeroIntro>

            <Link
              className="site-arrow-link working-hero__action"
              to={publicRoutePaths.contact}
              data-visit-section="joel_opening"
            >
              <span>Get in touch</span>
              <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
            </Link>
          </div>

          <ul className="working-hero__credentials" aria-label="Joel Griffiths credentials and practice details">
            <li>{qualification}</li>
            <li>ACA Registered</li>
            <li>Kink &amp; ENM informed</li>
            <li>LGBTQIA+ affirming</li>
          </ul>
        </Container>
      </section>

      <section className="site-section site-surface-warm" aria-labelledby="working-with-joel-intro-title">
        <Container className="working-intro">
          <div className="working-intro__copy">
            <h2 className="site-section-title" id="working-with-joel-intro-title" data-visit-section="joel_intro">
              Introducing Joel
            </h2>
            <p className="site-reading site-reading--lead">
              I’m Joel Griffiths, the counsellor behind Vive Counselling. I’m ACA-registered, based in Perth,
              and work online with adults across Australia.
            </p>
            <p className="site-reading">
              Counselling is my second career. I changed direction because I’m passionate about mental health
              and wanted to work with adults dealing with anxiety, low mood, trauma, shame, self-criticism,
              relationship difficulties, or concerns around sex and intimacy. General counselling remains a
              central part of my practice.
            </p>
            <p className="site-reading">
              My specialist interests grew from seeing that people in kink, LGBTQIA+, non-monogamous and
              sex-work communities did not always have the same access to counselling. I heard from people
              living with relational or sexual trauma who had trouble finding a therapist they felt they could
              talk to. Some had avoided therapy. Others had tried and come away feeling misunderstood, judged
              or pathologised. I wanted to provide a place where people could be taken seriously without the
              rest of their lives being treated as the problem.
            </p>
          </div>

          <figure className="working-intro__portrait site-portrait" aria-label="About Joel Griffiths">
            <div className="site-portrait__frame">
              <img src={person.image} alt={person.name} width="1024" height="1536" loading="lazy" decoding="async" />
            </div>
            <figcaption className="working-intro__caption site-portrait__footer">
              <strong>{person.name}</strong>
              <span>{qualification}</span>
            </figcaption>
          </figure>
        </Container>
      </section>

      <section className="site-section site-surface-paper" aria-labelledby="working-approach-title">
        <Container className="working-approach">
          <div className="working-approach__intro">
            <h2 className="site-section-title" id="working-approach-title" data-visit-section="joel_approach">
              How I work
            </h2>
            <p className="site-reading">
              My work is psychodynamic and attachment-informed, held within an integrative frame. In practice,
              that means looking beneath the immediate problem to what shaped it, what purpose it has served,
              and how it now shows up in relationships, work, shame, desire, anger, and the session itself.
            </p>
            <p className="site-reading">
              The work balances what feels immediate and pressing with developing a clearer, more honest
              understanding of yourself. Some sessions may be about untangling something happening right now.
              Others may slow down around the way you respond, withdraw, overthink, accommodate, protect
              yourself, or lose contact with what you want.
            </p>
          </div>

          <ApproachTabs />
        </Container>
      </section>

      <section className="site-section site-surface-dark" aria-labelledby="issues-i-work-with">
        <Container className="working-topics">
          <h2
            className="working-topics__heading site-section-title"
            id="issues-i-work-with"
            data-visit-section="joel_topics"
            tabIndex={-1}
          >
            Some of the issues I work with
          </h2>

          <ul className="working-topics__list" aria-label="Examples of what people bring to counselling">
            {topics.map(({ title, body }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
            <li className="working-topics__closing site-surface-light">
              <h3>Something else?</h3>
              <p>
                Sometimes what's going on doesn't quite match any of these. It may be more specific, a bit
                of a mix, or just difficult to explain.
              </p>
            </li>
          </ul>
        </Container>
      </section>

      <ContactInvitation />
    </main>
  );
}
