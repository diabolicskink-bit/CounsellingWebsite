import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronDown, ChevronRight, EyeOff, Route } from "lucide-react";
import type { AnalyticsVisit, VisitorAnalyticsReport } from "../../contracts/analyticsContract";
import {
  contactSelectionLabel,
  enquiryOptionForEvent,
  eventDetail,
  eventLabel,
  formatActiveTime,
  formatDate,
  formatDateTime,
  formatLongActiveTime,
  formatTime,
  outcomeDisplay,
  sectionLabels,
  sourceDetail,
  sourceLabel,
  visitorLabel,
} from "./analyticsFormatters";
import { buildContactPath, pageLabel, type ContactPathStep } from "./contactPath";
import {
  BotMark,
  DeviceMark,
  EnquiryExclusionButton,
  LocationMark,
  SocialActionMark,
  SourceMark,
  VisitDetailPanel,
  WebDriverMark,
} from "./VisitDetails";
import type { EnquiryOutcome } from "./enquiryOutcomes";
import type { JourneyExclusions } from "./useJourneyExclusions";
import {
  enquiryPath,
  formatElapsed,
  isCountedEnquiry,
  journeySpanSeconds,
  returnGapSeconds,
  type VisitorJourney,
} from "./visitorJourney";

const padCount = (count: number) => String(count).padStart(2, "0");

const plural = (count: number, singular: string) => count === 1 ? singular : `${singular}s`;

function outcomeTone({ kind, visitEvent }: EnquiryOutcome) {
  if (kind === "failed") return "failed";
  if (visitEvent.isEnquiryExcluded) return "excluded";
  return kind === "form" ? "sent" : "contact";
}

function arrivalPhrase(visit: AnalyticsVisit) {
  switch (visit.trafficSource) {
    case "paid":
    case "repeat_paid": {
      const ad = visit.trafficSource === "paid" ? "a paid ad" : "a repeat paid ad click";
      return visit.matchedKeyword ? `from ${ad} matched to “${visit.matchedKeyword}”` : `from ${ad}`;
    }
    case "referral":
      return `from ${visit.referrerHost ?? "a referring site"}`;
    case "internal":
      return "from an internal link";
    case "direct":
      return "directly";
  }
}

function OutcomeChip({ outcome }: { outcome: EnquiryOutcome }) {
  const { Icon, label } = outcomeDisplay[outcome.kind];
  const tone = outcomeTone(outcome);

  return (
    <span className={`journey-outcome-chip journey-tone--${tone}`}>
      <Icon aria-hidden="true" size={13} />
      {label}
      {tone === "excluded" ? <small>Excluded</small> : null}
    </span>
  );
}

export function JourneyHero({ exclusions, journey, report }: {
  exclusions: JourneyExclusions;
  journey: VisitorJourney;
  report: VisitorAnalyticsReport;
}) {
  const { isExcluded, visitorId } = report;
  const { activeSeconds, outcomes, pageViews, pages, visits } = journey;
  const [firstVisit] = visits;
  const label = visitorLabel(visitorId);
  const span = formatElapsed(journeySpanSeconds(visits));
  const returns = visits.length - 1;
  const countedEnquiries = outcomes.filter(isCountedEnquiry).length;
  const excludedEnquiries = outcomes.filter(({ kind, visitEvent }) =>
    kind !== "failed" && visitEvent.isEnquiryExcluded).length;
  const failedSends = outcomes.filter(({ kind }) => kind === "failed").length;
  const enquiryNotes = [
    excludedEnquiries ? `${excludedEnquiries} excluded` : null,
    failedSends ? `${failedSends} failed ${plural(failedSends, "send")}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <section className="journey-hero" aria-labelledby="journey-title">
      <div className="journey-hero__identity">
        <span aria-hidden="true">{label.replace("Visitor ", "")}</span>
        <div>
          <p className="signal-kicker">Visitor journey</p>
          <h1 className="signal-report-title" id="journey-title">{label}</h1>
          <p className="signal-report-intro">
            First arrived {arrivalPhrase(firstVisit)} on {formatDate(firstVisit.dateKey, true)}.
            {returns ? ` Returned ${returns} ${plural(returns, "time")} over ${span}.` : null}
          </p>
          <div className="journey-exclusion">
            <button
              aria-label={isExcluded ? `Include ${label} in reports` : `Exclude ${label} from reports`}
              aria-pressed={isExcluded}
              disabled={exclusions.disabled}
              onClick={() => exclusions.toggleVisitor(report)}
              type="button"
            >
              <span aria-hidden="true"><i /></span>
              <EyeOff aria-hidden="true" size={15} />
              <strong>{isExcluded ? "Visitor excluded from all reports" : "Exclude visitor from all reports"}</strong>
              {exclusions.visitorStatus === "saving" ? <small>Saving</small> : null}
            </button>
            {exclusions.visitorStatus === "error" ? <p role="alert">Could not update this visitor. Try again.</p> : null}
          </div>
        </div>
      </div>

      <dl className="journey-hero__stats">
        <div>
          <dt>Visits</dt>
          <dd>
            <strong>{padCount(visits.length)}</strong>
            <small>{returns ? `Over ${span}` : "Single visit"}</small>
          </dd>
        </div>
        <div>
          <dt>Pages read</dt>
          <dd>
            <strong>{padCount(pageViews.length)}</strong>
            <small>{pages.length} unique {plural(pages.length, "page")}</small>
          </dd>
        </div>
        <div>
          <dt>Active time</dt>
          <dd>
            <strong>{activeSeconds ? formatLongActiveTime(activeSeconds) : "–"}</strong>
            <small>
              {activeSeconds
                ? `${formatActiveTime(Math.round(activeSeconds / visits.length))} per visit`
                : "Not recorded"}
            </small>
          </dd>
        </div>
        <div>
          <dt>Enquiries</dt>
          <dd>
            <strong>{padCount(countedEnquiries)}</strong>
            <small>{enquiryNotes || (countedEnquiries ? "All counted" : "None recorded")}</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function JourneyLifeline({
  focusedVisitId,
  journey,
  onSelectVisit,
}: {
  focusedVisitId?: string;
  journey: VisitorJourney;
  onSelectVisit: (visitId: string) => void;
}) {
  const trackRef = useRef<HTMLOListElement>(null);

  // Long journeys scroll sideways; centre the focused stop without moving the page.
  useEffect(() => {
    const track = trackRef.current;
    const focusedStop = track?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!track || !focusedStop) return;
    track.scrollLeft = focusedStop.offsetLeft - (track.clientWidth - focusedStop.offsetWidth) / 2;
  }, [focusedVisitId]);

  return (
    <section className="journey-section" aria-labelledby="journey-lifeline-title">
      <header className="signal-report__section-header">
        <div>
          <p className="signal-kicker">Oldest to newest</p>
          <h2 id="journey-lifeline-title">Lifeline</h2>
        </div>
        <p>Each stop is a visit, coloured by how it arrived. Select one to open it below.</p>
      </header>

      <ol className="journey-lifeline" ref={trackRef}>
        {journey.visits.map((visit, index) => {
          const previousVisit = journey.visits[index - 1];
          const { activeSeconds, outcomes } = visit;

          return (
            <li key={visit.id}>
              {previousVisit ? (
                <span className="journey-lifeline__gap">
                  <small>{formatElapsed(returnGapSeconds(previousVisit, visit))} later</small>
                </span>
              ) : null}
              <button
                aria-current={visit.id === focusedVisitId ? "true" : undefined}
                className={`journey-stop journey-stop--${visit.trafficSource}`}
                onClick={() => onSelectVisit(visit.id)}
                type="button"
              >
                <span className="journey-stop__marker">{padCount(visit.visitNumber)}</span>
                <strong>{formatDate(visit.dateKey, true)}</strong>
                <time dateTime={visit.startedAt}>{formatTime(visit.startedAt)}</time>
                <span className="journey-stop__source">{sourceLabel(visit.trafficSource)}</span>
                <small>
                  {visit.pageViews.length} {plural(visit.pageViews.length, "page")}
                  {activeSeconds ? ` · ${formatActiveTime(activeSeconds)}` : ""}
                </small>
                {outcomes.length || visit.isBot ? (
                  <span className="journey-stop__signals">
                    {outcomes.map((outcome) => {
                      const { Icon, label } = outcomeDisplay[outcome.kind];
                      const tone = outcomeTone(outcome);
                      return (
                        <span
                          className={`journey-signal journey-tone--${tone}`}
                          key={outcome.visitEvent.id}
                          title={tone === "excluded" ? `${label} (excluded)` : label}
                        >
                          <Icon aria-hidden="true" size={13} />
                          <span className="signal-visually-hidden">{label}</span>
                        </span>
                      );
                    })}
                    {visit.isBot ? (
                      <span className="journey-signal journey-signal--bot" title={visit.botName ?? "Bot"}>
                        <Bot aria-hidden="true" size={13} />
                        <span className="signal-visually-hidden">Bot visit</span>
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function paidHistoryLabel(paidVisits: AnalyticsVisit[]) {
  const [latestPaidVisit] = paidVisits;
  if (!latestPaidVisit) return "No paid visit before this enquiry";

  const keyword = latestPaidVisit.matchedKeyword ? ` · “${latestPaidVisit.matchedKeyword}”` : "";
  const earlier = paidVisits.length - 1;
  return `Visit ${latestPaidVisit.visitNumber} · ${sourceLabel(latestPaidVisit.trafficSource)}${keyword}`
    + (earlier ? ` · ${earlier} earlier paid ${plural(earlier, "visit")}` : "");
}

function EnquiryPathCard({
  exclusions,
  journey,
  onShowInTimeline,
  outcome,
}: {
  exclusions: JourneyExclusions;
  journey: VisitorJourney;
  onShowInTimeline: () => void;
  outcome: EnquiryOutcome;
}) {
  const { kind, visit, visitEvent } = outcome;
  const { Icon, label } = outcomeDisplay[kind];
  const path = enquiryPath(journey, outcome);
  const isFirstVisit = visit.id === path.firstVisit.id;
  const elapsed = formatElapsed(path.secondsSinceFirstVisit);
  const contactOption = kind === "form" || kind === "failed"
    ? enquiryOptionForEvent(visit, visitEvent)
    : null;
  const failureReason = kind === "failed" ? eventDetail(visitEvent) : null;

  return (
    <article className={`journey-path journey-tone--${outcomeTone(outcome)}`} aria-labelledby="journey-path-title">
      <header>
        <span className="journey-path__icon"><Icon aria-hidden="true" size={20} /></span>
        <div>
          <p className="signal-kicker">Path to this {kind === "failed" ? "attempt" : "enquiry"}</p>
          <h3 id="journey-path-title">{label}</h3>
          <p>
            {formatDateTime(visitEvent.occurredAt)}
            {visitEvent.isEnquiryExcluded ? " · Excluded from enquiry reporting" : ""}
          </p>
        </div>
      </header>

      <dl>
        <div><dt>Visit</dt><dd>{visit.visitNumber} of {visit.totalVisits}</dd></div>
        <div>
          <dt>Since first arrival</dt>
          <dd>{isFirstVisit ? `${elapsed}, during the first visit` : elapsed}</dd>
        </div>
        <div>
          <dt>First arrival</dt>
          <dd><SourceMark source={path.firstVisit.trafficSource} /> {sourceDetail(path.firstVisit)}</dd>
        </div>
        {isFirstVisit ? null : (
          <div>
            <dt>This visit</dt>
            <dd><SourceMark source={visit.trafficSource} /> {sourceDetail(visit)}</dd>
          </div>
        )}
        <div><dt>Paid history</dt><dd>{paidHistoryLabel(path.paidVisits)}</dd></div>
        {contactOption ? <div><dt>Contact option</dt><dd>{contactOption}</dd></div> : null}
        {failureReason ? <div><dt>Failure</dt><dd>{failureReason}</dd></div> : null}
      </dl>

      <div className="journey-path__reading">
        <h4>
          Read beforehand
          <small>{path.pageViewsBefore} page {plural(path.pageViewsBefore, "view")}</small>
        </h4>
        {path.pagesBefore.length ? (
          <ol>
            {path.pagesBefore.map((pagePath) => <li key={pagePath}>{pagePath}</li>)}
          </ol>
        ) : <p>No page views were recorded before this {kind === "failed" ? "attempt" : "enquiry"}.</p>}
      </div>

      <footer>
        <button onClick={onShowInTimeline} type="button">
          <Route aria-hidden="true" size={16} />
          Show in timeline
        </button>
        <EnquiryExclusionButton exclusions={exclusions} visitEvent={visitEvent} />
      </footer>
    </article>
  );
}

export function JourneyEnquiries({
  exclusions,
  journey,
  onSelectOutcome,
  onShowInTimeline,
  selectedOutcome,
}: {
  exclusions: JourneyExclusions;
  journey: VisitorJourney;
  onSelectOutcome: (outcome: EnquiryOutcome) => void;
  onShowInTimeline: () => void;
  selectedOutcome: EnquiryOutcome;
}) {
  const { outcomes } = journey;

  return (
    <section className="journey-section" aria-labelledby="journey-enquiries-title">
      <header className="signal-report__section-header">
        <div>
          <p className="signal-kicker">
            {outcomes.length} {plural(outcomes.length, "outcome")} across {journey.visits.length} {plural(journey.visits.length, "visit")}
          </p>
          <h2 id="journey-enquiries-title">Enquiries</h2>
        </div>
        <p>Select an outcome to trace the path that led to it.</p>
      </header>

      <div className="journey-enquiries">
        <ol className="journey-outcomes">
          {outcomes.map((outcome) => {
            const { visit, visitEvent } = outcome;
            const { Icon, label } = outcomeDisplay[outcome.kind];
            const tone = outcomeTone(outcome);

            return (
              <li key={visitEvent.id}>
                <button
                  aria-current={visitEvent.id === selectedOutcome.visitEvent.id ? "true" : undefined}
                  className="journey-outcome"
                  onClick={() => onSelectOutcome(outcome)}
                  type="button"
                >
                  <span className={`journey-outcome__icon journey-tone--${tone}`}>
                    <Icon aria-hidden="true" size={17} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{formatDateTime(visitEvent.occurredAt)} · Visit {visit.visitNumber}</small>
                  </span>
                  {tone === "excluded" ? <em>Excluded</em> : null}
                </button>
              </li>
            );
          })}
        </ol>

        <EnquiryPathCard
          exclusions={exclusions}
          journey={journey}
          onShowInTimeline={onShowInTimeline}
          outcome={selectedOutcome}
        />
      </div>
    </section>
  );
}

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

export function JourneyVisits({
  exclusions,
  expandedVisitIds,
  focusedVisitId,
  highlightedEventId,
  journey,
  onToggleAll,
  onToggleVisit,
}: {
  exclusions: JourneyExclusions;
  expandedVisitIds: ReadonlySet<string>;
  focusedVisitId?: string;
  highlightedEventId?: string;
  journey: VisitorJourney;
  onToggleAll: (expand: boolean) => void;
  onToggleVisit: (visitId: string) => void;
}) {
  const allExpanded = journey.visits.every(({ id }) => expandedVisitIds.has(id));

  return (
    <section className="journey-section" aria-labelledby="journey-visits-title">
      <header className="signal-report__section-header">
        <div>
          <p className="signal-kicker">Oldest first</p>
          <h2 id="journey-visits-title">Visits</h2>
        </div>
        <button className="journey-visits__toggle-all" onClick={() => onToggleAll(!allExpanded)} type="button">
          {allExpanded ? "Collapse all" : "Expand all"}
        </button>
      </header>

      <ol className="journey-visits">
        {journey.visits.map((visit) => {
          const isExpanded = expandedVisitIds.has(visit.id);
          const isFocused = visit.id === focusedVisitId;
          const detailId = `journey-visit-detail-${visit.id}`;
          const { activeSeconds } = visit;

          return (
            <li
              className={isFocused ? "journey-visit journey-visit--focused" : "journey-visit"}
              id={`journey-visit-${visit.id}`}
              key={visit.id}
            >
              <button
                aria-controls={detailId}
                aria-expanded={isExpanded}
                className="journey-visit__summary"
                onClick={() => onToggleVisit(visit.id)}
                type="button"
              >
                <span className="journey-visit__number">{padCount(visit.visitNumber)}</span>
                <span className="journey-visit__heading">
                  <small>
                    {isFocused ? "Focused visit · " : ""}Visit {visit.visitNumber} of {visit.totalVisits}
                  </small>
                  <strong>{formatDate(visit.dateKey, true)} at {formatTime(visit.startedAt)}</strong>
                  <span className="journey-visit__markers">
                    <SourceMark source={visit.trafficSource} />
                    <BotMark visit={visit} />
                    <DeviceMark visit={visit} />
                    <LocationMark visit={visit} />
                    <WebDriverMark visit={visit} />
                    <SocialActionMark visit={visit} />
                    {visit.outcomes.map((outcome) => (
                      <OutcomeChip key={outcome.visitEvent.id} outcome={outcome} />
                    ))}
                  </span>
                </span>
                <span className="journey-visit__facts">
                  <span><small>Landing page</small><strong>{visit.landingPath}</strong></span>
                  <span><small>Pages</small><strong>{visit.pageViews.length}</strong></span>
                  <span>
                    <small>Active</small>
                    <strong>{activeSeconds ? formatActiveTime(activeSeconds) : "–"}</strong>
                  </span>
                </span>
                <span className="journey-visit__toggle">
                  {isExpanded ? "Hide" : "Details"}
                  <ChevronDown aria-hidden="true" size={17} />
                </span>
              </button>

              {isExpanded ? (
                <VisitDetailPanel
                  detailId={detailId}
                  exclusions={exclusions}
                  selectedEventId={highlightedEventId}
                  visit={visit}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
