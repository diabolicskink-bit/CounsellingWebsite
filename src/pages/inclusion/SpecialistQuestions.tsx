import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Container from "../../design-system/components/Container";
import "./specialist-questions.css";

export type SpecialistQuestion = {
  question: string;
  answer: ReactNode;
};

export type SpecialistReadingLink = {
  href: string;
  title: string;
  description: string;
};

type SpecialistQuestionsProps = {
  heading: string;
  questions: SpecialistQuestion[];
  reading: {
    heading: string;
    links: SpecialistReadingLink[];
  };
  /** Section material, chosen so the page's warm and sage bands keep alternating. */
  surface: "warm" | "sage";
};

const surfaceClassNames = {
  warm: "site-surface-warm",
  sage: "site-surface-sage",
} as const;

// Expandable questions beside a further-reading column, used once per specialist page.
export default function SpecialistQuestions({ heading, questions, reading, surface }: SpecialistQuestionsProps) {
  return (
    <section className={`site-section ${surfaceClassNames[surface]}`} aria-labelledby="specialist-questions-heading">
      <Container className="specialist-questions">
        <h2 className="site-section-title specialist-questions__title" id="specialist-questions-heading">
          {heading}
        </h2>

        <div className="specialist-questions__list">
          {questions.map((item) => (
            <details className="specialist-questions__item" key={item.question}>
              <summary>
                <span>{item.question}</span>
                <span className="specialist-questions__marker" aria-hidden="true" />
              </summary>
              <p className="site-reading site-text-links">{item.answer}</p>
            </details>
          ))}
        </div>

        <aside className="specialist-questions__reading" aria-labelledby="specialist-reading-heading">
          <h2 className="specialist-questions__reading-title" id="specialist-reading-heading">{reading.heading}</h2>
          <ul className="specialist-questions__reading-list">
            {reading.links.map((link) => (
              <li key={link.href}>
                <Link className="specialist-questions__reading-link" to={link.href}>
                  <span className="specialist-questions__reading-text">
                    <span className="specialist-questions__reading-link-title">{link.title}</span>
                    <span className="specialist-questions__reading-link-description">{link.description}</span>
                  </span>
                  <ArrowRight className="site-arrow" size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </Container>
    </section>
  );
}
