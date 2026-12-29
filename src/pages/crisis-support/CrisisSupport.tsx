import { ArrowUpRight, MessageSquareText, Phone } from "lucide-react";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import {
  nationalServices,
  stateServices,
  type PhoneContact,
  type Service,
  type StateService,
} from "./services";
import "./crisis-support.css";

const pageMetadata = getRouteMetadata(publicRoutePaths.crisisSupport);
const reviewDate = new Date(pageMetadata.lastReviewed).toLocaleDateString("en-AU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

function ContactLink({ label, number, area }: PhoneContact) {
  const isText = label === "Text";
  const Icon = isText ? MessageSquareText : Phone;
  const href = `${isText ? "sms" : "tel"}:${number.replace(/\s/g, "")}`;

  return (
    <a className="crisis-support-page__contact-action" href={href}>
      <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
      <span className="crisis-support-page__contact-label site-label site-label--small">{label}</span>
      <span className="crisis-support-page__contact-number">{area ? `${area} ${number}` : number}</span>
    </a>
  );
}

function ServiceDetails({ service, titleId }: { service: Service; titleId?: string }) {
  const { name, url, description, contacts, directoryNote } = service;

  return (
    <>
      <div className="crisis-support-page__service-copy">
        <h3 id={titleId}>
          <a className="site-text-link crisis-support-page__service-link" href={url}>
            <span>{name}</span>
            <ArrowUpRight aria-hidden="true" size={17} strokeWidth={1.8} />
          </a>
        </h3>
        <p>{description}</p>
        {directoryNote && <p className="crisis-support-page__state-note">{directoryNote}</p>}
      </div>
      <div className="crisis-support-page__service-actions">
        {contacts ? (
          contacts.map((contact) => (
            <ContactLink key={`${contact.label}-${contact.number}`} {...contact} />
          ))
        ) : (
          <a className="site-button" href={url}>
            <span>Find your local service</span>
            <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.8} />
          </a>
        )}
      </div>
    </>
  );
}

function stateServiceId(code: StateService["code"]) {
  return `crisis-${code.toLowerCase()}`;
}

function StateServiceItem({ service }: { service: StateService }) {
  const id = stateServiceId(service.code);
  const regionId = `${id}-region`;
  const titleId = `${id}-title`;

  return (
    <article className="crisis-support-page__state-service" id={id} aria-labelledby={`${regionId} ${titleId}`}>
      <p className="crisis-support-page__region" id={regionId}>
        {service.region}
      </p>
      <ServiceDetails service={service} titleId={titleId} />
    </article>
  );
}

export default function CrisisSupport() {
  useDocumentMetadata(pageMetadata.title, pageMetadata.description);

  return (
    <main className="site-page crisis-support-page">
      <section
        aria-labelledby="crisis-support-title"
        className="site-hero site-hero-surface crisis-support-page__hero"
      >
        <Container>
          <HeroIntro eyebrow="Crisis support services" id="crisis-support-title">
            Australian urgent mental health support services.
          </HeroIntro>
        </Container>
      </section>

      <section aria-labelledby="crisis-emergency-title" className="site-section crisis-support-page__emergency">
        <Container className="crisis-support-page__emergency-layout">
          <div className="crisis-support-page__emergency-copy">
            <h2 id="crisis-emergency-title">Immediate danger</h2>
            <p className="site-reading">
              Call Triple Zero (000) or go to the nearest hospital emergency department if you or
              someone else is in immediate danger or cannot safely wait for telephone support.
            </p>
          </div>
          <a className="site-button site-button--large crisis-support-page__emergency-call" href="tel:000">
            <Phone aria-hidden="true" size={21} strokeWidth={1.9} />
            <span>Call 000</span>
          </a>
        </Container>
      </section>

      <section aria-labelledby="crisis-support-guide-title" className="site-section site-surface-paper">
        <Container>
          <header className="crisis-support-page__section-heading">
            <h2 id="crisis-support-guide-title">Which service should I contact?</h2>
            <p className="site-reading">
              National crisis lines provide immediate telephone support. State and territory
              services can assess the need for an urgent public mental health response.
            </p>
          </header>

          <div className="crisis-support-page__guide-options">
            <article className="crisis-support-page__guide-option">
              <h3>Talk with a crisis supporter</h3>
              <p>
                Use a national service when you need someone to talk with now, or when you are
                worried about someone else.
              </p>
              <a className="site-text-link" href="#national-crisis-support-title">
                View national crisis services
              </a>
            </article>

            <article className="crisis-support-page__guide-option">
              <h3>Seek urgent mental health assessment</h3>
              <p>
                Contact your state or territory service for urgent mental health assessment,
                triage, advice or referral.
              </p>
              <a className="site-text-link" href="#state-crisis-support-title">
                View state and territory services
              </a>
            </article>
          </div>
        </Container>
      </section>

      <section aria-labelledby="national-crisis-support-title" className="site-section site-surface-warm">
        <Container>
          <header className="crisis-support-page__section-heading">
            <h2 id="national-crisis-support-title">National urgent support services</h2>
            <p className="site-reading">
              These free services are available 24 hours a day, 7 days a week. You can call for
              yourself or because you are worried about someone else.
            </p>
          </header>

          <ul className="crisis-support-page__national-list">
            {nationalServices.map((service) => (
              <li className="crisis-support-page__national-service" key={service.name}>
                <ServiceDetails service={service} />
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section aria-labelledby="state-crisis-support-title" className="site-section site-surface-paper">
        <Container>
          <header className="crisis-support-page__section-heading">
            <h2 id="state-crisis-support-title">State and territory urgent support services</h2>
            <p className="site-reading">
              These services provide mental health assessment, triage, advice or referral. They are
              public mental health access lines, not general counselling services.
            </p>
          </header>

          <nav className="crisis-support-page__location-index" aria-label="Choose a state or territory">
            <span>Jump to</span>
            <ul>
              {stateServices.map(({ code, region }) => (
                <li key={code}>
                  <a aria-label={`${code}: ${region}`} href={`#${stateServiceId(code)}`}>
                    {code}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {stateServices.map((service) => (
            <StateServiceItem key={service.code} service={service} />
          ))}

          <div className="crisis-support-page__information-note">
            <p>Published by Vive Counselling.</p>
            <p>
              Contact details and service information were checked against the official sources
              linked on this page on{" "}
              <time dateTime={pageMetadata.lastReviewed}>{reviewDate}</time>.
            </p>
          </div>
        </Container>
      </section>
    </main>
  );
}
