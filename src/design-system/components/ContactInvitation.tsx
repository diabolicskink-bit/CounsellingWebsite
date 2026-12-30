import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import { consultMinutes, sessionFees } from "../../shared/enquiry/fees";
import { visitEventTypes } from "../../shared/visits/events";
import { recordVisitEvent } from "../../tracking/visits/visitEvents";
import Container from "./Container";

const contactStartHref = `${publicRoutePaths.contact}#contact-start`;

function recordConsultCtaClick() {
  recordVisitEvent(visitEventTypes.consultCtaClicked, {});
}

/**
 * @item Contact invitation
 * @api <ContactInvitation />
 * @owns .contact-invitation, --contact-invitation-cut
 *
 * Closes a public content page with a free consult invitation and the practice's standard session fees.
 * The group fee link and the consult action both open the enquiry section on Contact. Only the consult
 * action records a `consult_cta_clicked` event.
 *
 * Takes no props. Use it once as the final section of a public page other than Contact.
 *
 * The layout responds to the available width and the visitor's text size.
 */
export default function ContactInvitation() {
  return (
    <section className="contact-invitation" aria-labelledby="contact-invitation-heading">
      <Container className="contact-invitation__layout">
        <div className="contact-invitation__introduction">
          <h2 className="contact-invitation__heading site-section-title" id="contact-invitation-heading">
            Want to talk first?
          </h2>
          <p className="site-reading">
            It can be hard to choose a counsellor from a website. I offer a free {consultMinutes}-minute consult
            so you can ask me questions, find out how I work and get a sense of whether I’m someone you’d feel
            comfortable talking to.
          </p>
          <p className="site-reading">
            You don’t need to know exactly what to say. A rough idea of what’s been going on is plenty, and there’s
            no pressure to book a session afterwards.
          </p>
        </div>

        <div className="contact-invitation__card">
          <dl className="contact-invitation__fees" data-visit-section="session_fees">
            <div>
              <dt>{consultMinutes}-minute consult</dt>
              <dd>Free</dd>
            </div>
            <div>
              <dt>Individual session</dt>
              <dd>${sessionFees.individual}</dd>
            </div>
            <div>
              <dt>Couples session</dt>
              <dd>${sessionFees.couples}</dd>
            </div>
            <div>
              <dt>More than two people</dt>
              <dd className="contact-invitation__fee-enquiry">
                <Link className="site-text-link" to={contactStartHref}>Ask about fees</Link>
              </dd>
            </div>
          </dl>
          <Link
            className="site-button site-button--large"
            data-visit-section="consult_button"
            to={contactStartHref}
            onClick={recordConsultCtaClick}
          >
            <span>Request a free consult</span>
            <ArrowRight aria-hidden="true" className="site-arrow" size={18} />
          </Link>
        </div>
      </Container>
    </section>
  );
}
