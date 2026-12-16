import { Fragment, useMemo, useState } from "react";
import { ChevronRight, Route } from "lucide-react";
import {
  contactSelectionLabel,
  eventLabel,
  formatActiveTime,
  formatLongActiveTime,
  outcomeDisplay,
  sectionLabels,
  sourceLabel,
} from "../visits/visitFormat";
import { formatDate } from "../../format";
import { buildContactPath, pageLabel, type ContactPathStep } from "./contactPath";
import { formatElapsed, type VisitorJourney } from "./visitorJourney";
import { plural, outcomeTone } from "./journeyFormat";

type EngagementProps = {
  journey: VisitorJourney;
  onShowInTimeline: (visitId: string, eventId?: string) => void;
};

// Long paths show their opening and ending; collapsing must hide at least two steps.
const collapsedLeadingSteps = 2;
const collapsedTrailingSteps = 3;

function ContactPathItem({ onShowInTimeline, showVisit, step }: {
  onShowInTimeline: EngagementProps["onShowInTimeline"];
  showVisit: boolean;
  step: ContactPathStep;
}) {
  const { actions, activeSeconds, page, sections, visit } = step;

  return (
    <li>
      {showVisit ? (
        <button className="journey-contact__visit" onClick={() => onShowInTimeline(visit.id)} type="button">
          Visit {visit.visitNumber} · {formatDate(visit.dateKey, true)} · {sourceLabel(visit.trafficSource)}
          <ChevronRight aria-hidden="true" size={14} />
        </button>
      ) : null}
      <div className="journey-contact__page">
        <strong>{page ? pageLabel(page.path) : "Page unknown"}</strong>
        {activeSeconds ? <small>{formatLongActiveTime(activeSeconds)} active</small> : null}
        {sections.length ? (
          <small className="journey-contact__sections">
            In view · {sections.map((section) => sectionLabels[section]).join(" · ")}
          </small>
        ) : null}
        {actions.map((event) => (
          <span key={event.id}>
            {contactSelectionLabel(event) ?? eventLabel(event)}{event.isEnquiryExcluded ? " (excluded)" : ""}
          </span>
        ))}
      </div>
    </li>
  );
}

function ContactPath({ journey, onShowInTimeline }: EngagementProps) {
  const {
    enquiry,
    hasExcludedEnquiry,
    last,
    pageCount,
    returnedTo,
    startedWithoutSend,
    steps,
    visitCount,
  } = useMemo(() => buildContactPath(journey), [journey]);
  const [isExpanded, setIsExpanded] = useState(false);
  const isCollapsible = steps.length > collapsedLeadingSteps + collapsedTrailingSteps + 1;
  const isCollapsed = isCollapsible && !isExpanded;
  const shownSteps = isCollapsed
    ? [...steps.slice(0, collapsedLeadingSteps), ...steps.slice(-collapsedTrailingSteps)]
    : steps;
  const Icon = enquiry ? outcomeDisplay[enquiry.kind].Icon : Route;
  const title = enquiry ? outcomeDisplay[enquiry.kind].label
    : hasExcludedEnquiry ? "Only excluded enquiries recorded"
    : startedWithoutSend ? "Form started, no send recorded"
    : "No enquiry recorded";

  return (
    <article className="journey-card journey-contact" aria-labelledby="journey-contact-title">
      <header>
        <h3 id="journey-contact-title">Path to contact</h3>
        <p>
          {pageCount} page {plural(pageCount, "view")} · {visitCount} {plural(visitCount, "visit")}
          {enquiry ? " up to the first counted enquiry" : ""}
        </p>
      </header>
      {last ? (
        <button
          className={`journey-contact__result journey-tone--${enquiry ? outcomeTone(enquiry) : "neutral"}`}
          onClick={() => onShowInTimeline(enquiry?.visit.id ?? last.visit.id, enquiry?.visitEvent.id)}
          type="button"
        >
          <Icon aria-hidden="true" size={19} />
          <span>
            <strong>{title}</strong>
            <small>
              {enquiry
                ? `Visit ${enquiry.visit.visitNumber} · ${formatElapsed(enquiry.secondsSinceArrival)} after first arrival`
                : last.page
                  ? `${pageCount === 1 ? "Only page" : "Last recorded page"} · ${pageLabel(last.page.path)}`
                  : `Visit ${last.visit.visitNumber}`}
            </small>
          </span>
          <ChevronRight aria-hidden="true" size={16} />
        </button>
      ) : <p className="journey-card__empty">No page or contact activity recorded.</p>}
      {returnedTo.length ? (
        <p className="journey-contact__return">
          <strong>Viewed on multiple visits</strong> {returnedTo.map(pageLabel).join(" · ")}
        </p>
      ) : null}
      {enquiry && startedWithoutSend ? (
        <p className="journey-contact__return">Form started before the link click. No form send recorded by then.</p>
      ) : null}

      <ol className="journey-contact__path">
        {shownSteps.map((step, index) => {
          const followsGap = isCollapsed && index === collapsedLeadingSteps;
          return (
            <Fragment key={step.page?.id ?? step.visit.id}>
              {followsGap ? (
                <li>
                  <button className="journey-contact__toggle" onClick={() => setIsExpanded(true)} type="button">
                    Show full path
                  </button>
                </li>
              ) : null}
              <ContactPathItem
                onShowInTimeline={onShowInTimeline}
                showVisit={followsGap || shownSteps[index - 1]?.visit.id !== step.visit.id}
                step={step}
              />
            </Fragment>
          );
        })}
      </ol>
      {isCollapsible && isExpanded ? (
        <button className="journey-contact__toggle" onClick={() => setIsExpanded(false)} type="button">
          Show first and last pages
        </button>
      ) : null}
      {steps.length ? (
        <p className="journey-contact__note">
          {steps.some(({ sections }) => sections.length)
            ? "In view means at least half of a tracked item was on screen for one second. It may not have been read."
            : "No section visibility recorded for this path."}
        </p>
      ) : null}
    </article>
  );
}

function PagesRead({ journey: { activeSeconds, pageViews, pages } }: { journey: VisitorJourney }) {
  // Bars follow active time where it was recorded, otherwise view counts.
  const metric = activeSeconds ? "activeSeconds" : "views";
  const peak = Math.max(1, ...pages.map((page) => page[metric]));

  return (
    <article className="journey-card" aria-labelledby="journey-reading-title">
      <header>
        <h3 id="journey-reading-title">What they read</h3>
        <p>
          {pages.length} {plural(pages.length, "page")} · {pageViews.length} {plural(pageViews.length, "view")}
          {activeSeconds ? ` · ${formatLongActiveTime(activeSeconds)} active` : ""}
        </p>
      </header>
      {pages.length ? (
        <ol className="journey-reading">
          {pages.map((page) => (
            <li key={page.path}>
              <span title={page.path}>{page.path}</span>
              <i aria-hidden="true">
                <b style={{ width: `${(page[metric] / peak) * 100}%` }} />
              </i>
              <strong>{page.activeSeconds ? formatActiveTime(page.activeSeconds) : "–"}</strong>
              <small>
                {page.views} {plural(page.views, "view")}
                {page.visits > 1 ? ` · ${page.visits} visits` : ""}
              </small>
            </li>
          ))}
        </ol>
      ) : <p className="journey-card__empty">No page views were recorded.</p>}
    </article>
  );
}

export function JourneyEngagement({ journey, onShowInTimeline }: EngagementProps) {
  return (
    <section className="journey-section" aria-labelledby="journey-engagement-title">
      <header className="signal-report__section-header">
        <div>
          <p className="signal-kicker">Across every visit</p>
          <h2 id="journey-engagement-title">Engagement</h2>
        </div>
        <p>Where they started, what came into view and where the recorded path ended.</p>
      </header>
      <div className="journey-engagement">
        <ContactPath journey={journey} onShowInTimeline={onShowInTimeline} />
        <PagesRead journey={journey} />
      </div>
    </section>
  );
}
