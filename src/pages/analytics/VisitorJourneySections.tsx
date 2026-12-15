import { useEffect, useRef, type CSSProperties } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  CircleCheck,
  CircleX,
  Eye,
  EyeOff,
  Mail,
  PhoneCall,
  Route,
  type LucideIcon,
} from "lucide-react";
import { getPerthDateKey, type AnalyticsVisit } from "../../contracts/analyticsContract";
import {
  enquiryOptionForEvent,
  eventDetail,
  formatActiveTime,
  formatDate,
  formatLongActiveTime,
  formatTime,
  sourceDetail,
  sourceLabel,
  visitActiveSeconds,
  visitorLabel,
} from "./analyticsFormatters";
import {
  BotMark,
  DeviceMark,
  LocationMark,
  SocialActionMark,
  SourceMark,
  VisitDetailPanel,
  WebDriverMark,
  type EnquiryExclusionControls,
} from "./VisitDetails";
import {
  enquiryPath,
  formatElapsed,
  isCountedEnquiry,
  journeyMilestoneKeys,
  journeySpanSeconds,
  returnGapSeconds,
  type JourneyMilestoneKey,
  type JourneyOutcome,
  type JourneyOutcomeKind,
  type JourneyPage,
  type VisitorJourney,
} from "./visitorJourney";

export type JourneyEnquiryControls = EnquiryExclusionControls & { disabled: boolean };

const outcomeDisplay = {
  email: { Icon: Mail, label: "Email enquiry" },
  failed: { Icon: CircleX, label: "Form send failed" },
  form: { Icon: CircleCheck, label: "Form enquiry" },
  phone: { Icon: PhoneCall, label: "Phone enquiry" },
} satisfies Record<JourneyOutcomeKind, { Icon: LucideIcon; label: string }>;

const milestoneLabels: Record<JourneyMilestoneKey, string> = {
  consultCta: "Consult button",
  contactPage: "Contact page",
  optionChosen: "Contact option chosen",
  formStarted: "Form started",
  formSubmitted: "Form submitted",
  formSent: "Form sent",
  directContact: "Phone or email clicked",
};

const formMilestones = journeyMilestoneKeys.filter((key) => key !== "directContact");

const padCount = (count: number) => String(count).padStart(2, "0");

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  count === 1 ? singular : pluralForm;

function formatMoment(timestamp: string) {
  return `${formatDate(getPerthDateKey(new Date(timestamp)), true)} at ${formatTime(timestamp)}`;
}

function outcomeTone({ kind, visitEvent }: JourneyOutcome) {
  if (kind === "failed") return "failed";
  if (visitEvent.isEnquiryExcluded) return "excluded";
  return kind === "form" ? "sent" : "contact";
}

function groupOutcomesByVisit(outcomes: JourneyOutcome[]) {
  const groups = new Map<string, JourneyOutcome[]>();
  for (const outcome of outcomes) {
    groups.set(outcome.visit.id, [...(groups.get(outcome.visit.id) ?? []), outcome]);
  }
  return groups;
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

function OutcomeChip({ outcome }: { outcome: JourneyOutcome }) {
  const { Icon, label } = outcomeDisplay[outcome.kind];
  const tone = outcomeTone(outcome);

  return (
    <span className={`journey-outcome-chip journey-outcome-chip--${tone}`}>
      <Icon aria-hidden="true" size={13} />
      {label}
      {tone === "excluded" ? <small>Excluded</small> : null}
    </span>
  );
}

type VisitorExclusionState = {
  disabled: boolean;
  isExcluded: boolean;
  status: "error" | "idle" | "saving";
  toggle: () => Promise<void>;
};

function VisitorExclusionToggle({
  exclusion: { disabled, isExcluded, status, toggle },
  label,
}: {
  exclusion: VisitorExclusionState;
  label: string;
}) {
  return (
    <div className="journey-exclusion">
      <button
        aria-label={isExcluded ? `Include ${label} in reports` : `Exclude ${label} from reports`}
        aria-pressed={isExcluded}
        disabled={disabled}
        onClick={() => void toggle()}
        type="button"
      >
        <span aria-hidden="true"><i /></span>
        <EyeOff aria-hidden="true" size={15} />
        <strong>{isExcluded ? "Visitor excluded from all reports" : "Exclude visitor from all reports"}</strong>
        {status === "saving" ? <small>Saving</small> : null}
      </button>
      {status === "error" ? <p role="alert">Could not update this visitor. Try again.</p> : null}
    </div>
  );
}

export function JourneyHero({
  exclusion,
  journey,
  visitorId,
}: {
  exclusion: VisitorExclusionState;
  journey: VisitorJourney;
  visitorId: string;
}) {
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
          <h1 id="journey-title">{label}</h1>
          <p>
            First arrived {arrivalPhrase(firstVisit)} on {formatDate(firstVisit.dateKey, true)}.
            {returns ? ` Returned ${returns} ${plural(returns, "time")} over ${span}.` : null}
          </p>
          <VisitorExclusionToggle exclusion={exclusion} label={label} />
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
            <strong>{padCount(pageViews)}</strong>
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
  focusedVisitId: string | null;
  journey: VisitorJourney;
  onSelectVisit: (visitId: string) => void;
}) {
  const outcomesByVisit = groupOutcomesByVisit(journey.outcomes);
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
          const outcomes = outcomesByVisit.get(visit.id) ?? [];
          const activeSeconds = visitActiveSeconds(visit);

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
                          className={`journey-signal journey-signal--${tone}`}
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
  enquiryExclusion,
  journey,
  onShowInTimeline,
  outcome,
}: {
  enquiryExclusion: JourneyEnquiryControls;
  journey: VisitorJourney;
  onShowInTimeline: (outcome: JourneyOutcome) => void;
  outcome: JourneyOutcome;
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
  const ExclusionIcon = visitEvent.isEnquiryExcluded ? Eye : EyeOff;

  return (
    <article className={`journey-path journey-path--${outcomeTone(outcome)}`} aria-labelledby="journey-path-title">
      <header>
        <span className="journey-path__icon"><Icon aria-hidden="true" size={20} /></span>
        <div>
          <p className="signal-kicker">Path to this {kind === "failed" ? "attempt" : "enquiry"}</p>
          <h3 id="journey-path-title">{label}</h3>
          <p>
            {formatMoment(visitEvent.occurredAt)}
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
        <button onClick={() => onShowInTimeline(outcome)} type="button">
          <Route aria-hidden="true" size={16} />
          Show in timeline
        </button>
        {kind === "failed" ? null : (
          <button
            className="journey-path__exclusion"
            disabled={enquiryExclusion.disabled}
            onClick={() => enquiryExclusion.onToggle(visitEvent)}
            type="button"
          >
            <ExclusionIcon aria-hidden="true" size={16} />
            {enquiryExclusion.savingEventId === visitEvent.id
              ? "Saving…"
              : visitEvent.isEnquiryExcluded ? "Restore this enquiry" : "Exclude this enquiry"}
          </button>
        )}
      </footer>
    </article>
  );
}

export function JourneyEnquiries({
  enquiryExclusion,
  journey,
  onSelectOutcome,
  onShowInTimeline,
  selectedOutcome,
}: {
  enquiryExclusion: JourneyEnquiryControls;
  journey: VisitorJourney;
  onSelectOutcome: (outcome: JourneyOutcome) => void;
  onShowInTimeline: (outcome: JourneyOutcome) => void;
  selectedOutcome: JourneyOutcome;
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
                  <span className={`journey-outcome__icon journey-outcome__icon--${tone}`}>
                    <Icon aria-hidden="true" size={17} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{formatMoment(visitEvent.occurredAt)} · Visit {visit.visitNumber}</small>
                  </span>
                  {tone === "excluded" ? <em>Excluded</em> : null}
                </button>
              </li>
            );
          })}
        </ol>

        <EnquiryPathCard
          enquiryExclusion={enquiryExclusion}
          journey={journey}
          onShowInTimeline={onShowInTimeline}
          outcome={selectedOutcome}
        />
      </div>
    </section>
  );
}

function progressSummary(milestones: VisitorJourney["milestones"]) {
  const furthestStep = [...formMilestones].reverse().find((key) => milestones[key]);
  const summary = [
    furthestStep === "formSent"
      ? "Sent the contact form."
      : furthestStep ? `Furthest step: ${milestoneLabels[furthestStep].toLowerCase()}.` : null,
    milestones.directContact ? "Clicked a phone or email link." : null,
  ].filter(Boolean).join(" ");

  return summary || "No contact steps recorded.";
}

function ContactProgress({ milestones }: { milestones: VisitorJourney["milestones"] }) {
  return (
    <article className="journey-card" aria-labelledby="journey-progress-title">
      <header>
        <h3 id="journey-progress-title">Contact progress</h3>
        <p>{progressSummary(milestones)}</p>
      </header>
      <ol className="journey-progress">
        {journeyMilestoneKeys.map((key) => {
          const moment = milestones[key];
          return (
            <li
              className={moment ? "journey-progress__step journey-progress__step--reached" : "journey-progress__step"}
              key={key}
            >
              <span aria-hidden="true">{moment ? <Check size={13} strokeWidth={3} /> : null}</span>
              <strong>{milestoneLabels[key]}</strong>
              <small>
                {moment
                  ? `Visit ${moment.visit.visitNumber} · ${formatMoment(moment.occurredAt)}`
                  : "Not reached"}
              </small>
            </li>
          );
        })}
      </ol>
    </article>
  );
}

function PagesRead({ journey: { activeSeconds, pageViews, pages } }: { journey: VisitorJourney }) {
  // Bars follow active time where it was recorded, otherwise view counts.
  const measure = activeSeconds
    ? (page: JourneyPage) => page.activeSeconds
    : (page: JourneyPage) => page.views;
  const peak = Math.max(1, ...pages.map(measure));

  return (
    <article className="journey-card" aria-labelledby="journey-reading-title">
      <header>
        <h3 id="journey-reading-title">What they read</h3>
        <p>
          {pages.length} {plural(pages.length, "page")} · {pageViews} {plural(pageViews, "view")}
          {activeSeconds ? ` · ${formatLongActiveTime(activeSeconds)} active` : ""}
        </p>
      </header>
      {pages.length ? (
        <ol className="journey-reading">
          {pages.map((page) => (
            <li key={page.path}>
              <span title={page.path}>{page.path}</span>
              <i aria-hidden="true">
                <b style={{ "--journey-reading-width": `${(measure(page) / peak) * 100}%` } as CSSProperties} />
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

export function JourneyEngagement({ journey }: { journey: VisitorJourney }) {
  return (
    <section className="journey-section" aria-labelledby="journey-engagement-title">
      <header className="signal-report__section-header">
        <div>
          <p className="signal-kicker">Across every visit</p>
          <h2 id="journey-engagement-title">Engagement</h2>
        </div>
        <p>How close this visitor came to making contact, and which pages held their attention.</p>
      </header>
      <div className="journey-engagement">
        <ContactProgress milestones={journey.milestones} />
        <PagesRead journey={journey} />
      </div>
    </section>
  );
}

export function JourneyVisits({
  enquiryExclusion,
  expandedVisitIds,
  focusedVisitId,
  highlightedEventId,
  journey,
  onToggleAll,
  onToggleVisit,
}: {
  enquiryExclusion: JourneyEnquiryControls;
  expandedVisitIds: ReadonlySet<string>;
  focusedVisitId: string | null;
  highlightedEventId: string | null;
  journey: VisitorJourney;
  onToggleAll: (expand: boolean) => void;
  onToggleVisit: (visitId: string) => void;
}) {
  const outcomesByVisit = groupOutcomesByVisit(journey.outcomes);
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
          const activeSeconds = visitActiveSeconds(visit);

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
                    {(outcomesByVisit.get(visit.id) ?? []).map((outcome) => (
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
                  enquiryExclusion={enquiryExclusion}
                  headingLevel="h3"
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
