import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { visitEventTypes } from "../shared/visits/events";
import { publicRoutePaths } from "../app/routes";
import { recordVisitEvent } from "../tracking/visits/visitEvents";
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
 * The closing invitation at the end of a public content page: the case for a free 15-minute consult beside a card
 * of fees. The card opens with the free consult, gives a contact link for more than two people, and ends with the
 * consult action, which records a `consult_cta_clicked` event.
 *
 * No props: its copy, destinations, fees, surface, layout and interaction are fixed. Pages choose only where it
 * goes: at most once, as the final section, and not on Contact or development routes.
 *
 * The layout follows its own width and the visitor's text size rather than the screen.
 */
export default function ContactInvitation() {
  return (
    <section className="contact-invitation" aria-labelledby="contact-invitation-heading">
      <Container className="contact-invitation__layout">
        <div className="contact-invitation__introduction">
          <h2 className="contact-invitation__heading" id="contact-invitation-heading">
            Want to talk first?
          </h2>
          <p className="site-reading">
            It can be hard to choose a counsellor from a website. I offer a free 15-minute consult so you can ask me
            questions, find out how I work and get a sense of whether I’m someone you’d feel comfortable talking to.
          </p>
          <p className="site-reading">
            You don’t need to know exactly what to say. A rough idea of what’s been going on is plenty, and there’s
            no pressure to book a session afterwards.
          </p>
        </div>

        <div className="contact-invitation__card">
          <dl className="contact-invitation__fees" data-visit-section="session_fees">
            <div>
              <dt>15-minute consult</dt>
              <dd>Free</dd>
            </div>
            <div>
              <dt>Individual session</dt>
              <dd>$120</dd>
            </div>
            <div>
              <dt>Couples session</dt>
              <dd>$150</dd>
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
