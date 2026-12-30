import { useEffect, useState } from "react";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import { businessHours, enquiryEmail, enquiryPhone } from "../../shared/enquiry/contact";
import { consultMinutes, sessionFees, sessionMinutes } from "../../shared/enquiry/fees";
import { getActiveAustralianTimeZoneOptions, getBusinessHoursByTimeZone } from "../../shared/enquiry/timeZones";
import { trackPhoneLinkClicked } from "../../tracking/third-party/analytics";
import { recordVisitEvent } from "../../tracking/visits/visitEvents";
import EnquiryForm from "./EnquiryForm";
import "./contact.css";

type ContactPageProps = {
  initialRenderAt: string;
};

const contactMetadata = getRouteMetadata(publicRoutePaths.contact);

function BusinessHoursTable({ date }: { date: Date }) {
  return (
    <table className="contact-page__business-hours">
      <caption>{businessHours.days}</caption>
      <tbody>
        {getBusinessHoursByTimeZone(date).map(({ abbreviation, hours }) => (
          <tr key={abbreviation}>
            <th scope="row">{abbreviation}</th>
            <td>{hours}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Contact({ initialRenderAt }: ContactPageProps) {
  useDocumentMetadata(contactMetadata.title, contactMetadata.description);

  // Match the prerendered HTML first, then refresh both sets of time zones together.
  const [date, setDate] = useState(() => new Date(initialRenderAt));
  useEffect(() => {
    setDate(new Date());
  }, []);

  return (
    <main className="site-page contact-page">
      <section className="site-hero site-hero-surface contact-page__hero" aria-labelledby="contact-title">
        <Container>
          <HeroIntro eyebrow="Contact and fees" id="contact-title" data-visit-section="contact_opening">
            Make an enquiry.
          </HeroIntro>
        </Container>
      </section>

      <section
        aria-labelledby="contact-enquiry-intro-title"
        className="contact-page__enquiry site-section site-surface-warm"
        id="contact-start"
        tabIndex={-1}
      >
        <Container className="contact-page__enquiry-layout">
          <header className="contact-page__enquiry-intro">
            <h2 id="contact-enquiry-intro-title">Get in touch</h2>
            <p className="site-reading">
              Send me a message to ask a question or arrange a session.
            </p>
            <p className="site-reading">
              If you’d like to talk first, I offer a free {consultMinutes}-minute consultation
              so you can tell me a little about what you’d like help with and see
              how you feel talking with me. There’s no obligation to book a
              session afterwards.
            </p>

            <address
              aria-label="Contact Joel directly"
              className="contact-page__direct-contact"
              data-visit-section="contact_details"
            >
              <span>Email</span>
              <a className="site-text-link" href={`mailto:${enquiryEmail}`}>
                {enquiryEmail}
              </a>
              <span>Phone</span>
              <a
                className="site-text-link"
                href={enquiryPhone.href}
                onClick={() => {
                  trackPhoneLinkClicked();
                  recordVisitEvent("phone_link_clicked", {});
                }}
              >
                {enquiryPhone.label}
              </a>
              <span className="contact-page__hours-label">Hours</span>
              <BusinessHoursTable date={date} />
            </address>
          </header>

          <EnquiryForm timeZoneOptions={getActiveAustralianTimeZoneOptions(date)} />
        </Container>
      </section>

      <section
        aria-labelledby="contact-fees-title"
        className="contact-page__fees"
        id="contact-fees"
        tabIndex={-1}
      >
        <Container>
          <h2 className="contact-page__sr-only" id="contact-fees-title">
            Fees and session details
          </h2>
          <dl className="contact-page__fee-list" data-visit-section="session_fees">
            <div>
              <dt className="site-label">Initial consult</dt>
              <dd>
                <strong>Free</strong>
                <span>{consultMinutes} minutes</span>
              </dd>
            </div>
            <div>
              <dt className="site-label">Individual</dt>
              <dd>
                <strong>${sessionFees.individual}</strong>
                <span>{sessionMinutes} minutes</span>
              </dd>
            </div>
            <div>
              <dt className="site-label">Couples</dt>
              <dd>
                <strong>${sessionFees.couples}</strong>
                <span>{sessionMinutes} minutes</span>
              </dd>
            </div>
            <div>
              <dt className="site-label">More than two?</dt>
              <dd>
                <a className="site-text-link contact-page__fee-action" href="#contact-start">
                  Get in touch
                </a>
              </dd>
            </div>
          </dl>
        </Container>
      </section>
    </main>
  );
}
