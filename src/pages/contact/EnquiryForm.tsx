import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { publicRoutePaths } from "../../app/routes";
import { enquiryFailureContent, enquirySuccessContent } from "../../shared/enquiry/contact";
import { contactPaths, enquiryFieldLimits, enquiryTypes, findContactPath } from "../../shared/enquiry/contract";
import type { TimeZoneOption } from "../../shared/enquiry/timeZones";
import {
  trackContactOptionSelected,
  trackEnquiryStarted,
  trackSuccessfulEnquirySubmission,
} from "../../tracking/third-party/analytics";
import { recordVisitEvent } from "../../tracking/visits/visitEvents";
import { getCurrentVisitEventContext } from "../../tracking/visits/visitSession";

type EnquiryFormProps = {
  timeZoneOptions: readonly TimeZoneOption[];
};

type SubmitStatus = "idle" | "sending" | "success" | "error";

const enquiryPathOptions = [
  {
    ...contactPaths.question,
    submitLabel: "Send message",
    title: "General Enquiry / Ask a Question",
  },
  {
    ...contactPaths.consult,
    submitLabel: "Request Consult",
    title: "Schedule a free consult",
  },
  {
    ...contactPaths.appointment,
    submitLabel: "Send session enquiry",
    title: "Make an appointment",
  },
];

async function sendEnquiry(form: HTMLFormElement) {
  const visit = getCurrentVisitEventContext();
  const response = await fetch(form.action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...Object.fromEntries(new FormData(form)),
      analyticsPageViewId: visit?.pageViewId,
      analyticsVisitId: visit?.visitId,
    }),
  });

  return response.ok && (await response.json())?.ok === true;
}

function revealError(element: HTMLDivElement | null) {
  element?.scrollIntoView({ behavior: "instant", block: "nearest" });
}

function focusConfirmation(element: HTMLDivElement | null) {
  if (!element) return;

  element.focus({ preventScroll: true });
  element.scrollIntoView({ behavior: "instant", block: "center" });
}

function EnquirySuccess() {
  return (
    <section className="contact-page__success">
      <div
        className="contact-page__success-status"
        ref={focusConfirmation}
        role="status"
        tabIndex={-1}
      >
        <span className="contact-page__success-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="m6.5 12.5 3.3 3.3 7.7-8" />
          </svg>
        </span>
        <div className="contact-page__success-copy">
          <h2>{enquirySuccessContent.title}</h2>
          <p>{enquirySuccessContent.note}</p>
        </div>
      </div>
    </section>
  );
}

export default function EnquiryForm({ timeZoneOptions }: EnquiryFormProps) {
  const pathRef = useRef<HTMLSelectElement>(null);
  const enquiryStarted = useRef(false);
  const submissionInProgress = useRef(false);
  const [selectedPath, setSelectedPath] = useState<string>();
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("idle");

  useEffect(() => {
    // Keep a choice made in the native form before React took over.
    setSelectedPath(pathRef.current?.value ?? "");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInProgress.current) return;

    submissionInProgress.current = true;
    const pending = sendEnquiry(event.currentTarget);
    setSubmitStatus("sending");
    const sent = await pending.catch(() => false);
    submissionInProgress.current = false;

    setSubmitStatus(sent ? "success" : "error");
    if (sent) trackSuccessfulEnquirySubmission("contact");
  }

  function handleFormInput(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (enquiryStarted.current || target === pathRef.current) return;
    if (target instanceof HTMLInputElement && target.name === "website") return;

    enquiryStarted.current = true;
    trackEnquiryStarted();
    recordVisitEvent("enquiry_started", {});
  }

  function handlePathChange(value: string) {
    const path = findContactPath(value);
    if (!path) return;

    setSelectedPath(path.value);
    setSubmitStatus("idle");
    trackContactOptionSelected(path.value);
    recordVisitEvent("contact_option_selected", { option: path.value });
  }

  if (submitStatus === "success") {
    return <EnquirySuccess />;
  }

  const nativeForm = selectedPath === undefined;
  const selectedOption = enquiryPathOptions.find(option => option.value === selectedPath);
  const isBooking = selectedOption?.enquiryType === enquiryTypes.booking.value;
  const isConsult = selectedPath === contactPaths.consult.value;
  const sending = submitStatus === "sending";

  return (
    <form
      action="/api/enquiry"
      aria-busy={sending}
      aria-labelledby="contact-form-title"
      className="contact-page__form"
      data-clarity-mask="true"
      method="post"
      onInputCapture={handleFormInput}
      onSubmit={handleSubmit}
    >
      <input
        aria-hidden="true"
        autoComplete="off"
        maxLength={enquiryFieldLimits.website}
        name="website"
        tabIndex={-1}
      />

      <fieldset className="contact-page__form-details" disabled={sending}>
        <div className="contact-page__form-start">
          <h2 className="site-label site-label--large" id="contact-form-title" data-visit-section="contact_form">
            Contact Vive Counselling
          </h2>

          <div className="contact-page__form-fields">
            <label className="contact-page__form-field">
              <span>Name</span>
              <input
                autoComplete="name"
                id="contact-name"
                maxLength={enquiryFieldLimits.name}
                name="name"
                placeholder="Your name"
                required
                type="text"
              />
            </label>

            <label className="contact-page__form-field">
              <span>Email</span>
              <input
                autoComplete="email"
                id="contact-email"
                maxLength={enquiryFieldLimits.email}
                name="email"
                placeholder="you@example.com"
                required
                type="email"
              />
            </label>

            <label className="contact-page__form-field contact-page__form-field--wide">
              <span>Your message</span>
              <textarea
                id="contact-message"
                maxLength={enquiryFieldLimits.message}
                name="message"
                required
                rows={4}
              />
            </label>
          </div>
        </div>

        <div className="contact-page__form-field contact-page__enquiry-path">
          <select
            aria-label="How would you like to start?"
            data-visit-section="contact_options"
            defaultValue=""
            id="contact-path"
            name="contactPath"
            onChange={event => handlePathChange(event.currentTarget.value)}
            ref={pathRef}
            required
          >
            <option disabled value="">Choose an option</option>
            {enquiryPathOptions.map(({ title, value }) => (
              <option key={value} value={value}>{title}</option>
            ))}
          </select>
        </div>

        {(nativeForm || isBooking) && (
          <div className="contact-page__form-fields contact-page__form-fields--conditional">
            <label className="contact-page__form-field contact-page__form-field--wide">
              <span>Availability{nativeForm && " (required for an appointment or consult)"}</span>
              <input
                id="contact-availability"
                maxLength={enquiryFieldLimits.availability}
                name="availability"
                placeholder="For example: Tuesday after 3pm"
                required={isBooking}
                type="text"
              />
            </label>

            {(nativeForm || isConsult) && (
              <label className="contact-page__form-field">
                <span>Mobile number{nativeForm && " (required for a consult)"}</span>
                <input
                  autoComplete="tel"
                  id="contact-mobile"
                  maxLength={enquiryFieldLimits.mobile}
                  name="mobile"
                  placeholder="For example: 0412 345 678"
                  required={isConsult}
                  type="tel"
                />
              </label>
            )}

            <label className="contact-page__form-field">
              <span>Timezone{nativeForm && " (required for an appointment or consult)"}</span>
              <select defaultValue="" id="contact-timezone" name="timeZone" required={isBooking}>
                <option value="">Select your timezone</option>
                {timeZoneOptions.map(({ label, value }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        <button className="site-button" type="submit">
          {sending ? "Sending..." : selectedOption?.submitLabel ?? "Send enquiry"}
        </button>

        {submitStatus === "error" && (
          <div className="contact-page__form-error" ref={revealError} role="alert">
            <p>
              {enquiryFailureContent.messageBeforeEmail}{" "}
              <a className="site-text-link" href={`mailto:${enquiryFailureContent.email}`}>
                {enquiryFailureContent.email}
              </a>{" "}
              {enquiryFailureContent.messageAfterEmail}
            </p>
          </div>
        )}
      </fieldset>

      <p className="contact-page__crisis-note">
        If you’re in crisis, <Link className="site-text-link" to={publicRoutePaths.crisisSupport}>find support now</Link>.
      </p>
    </form>
  );
}
