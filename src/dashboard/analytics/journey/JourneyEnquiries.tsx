import { Route } from "lucide-react";
import type { AnalyticsVisit } from "../../../shared/reporting/reports";
import {
  enquiryOptionForEvent,
  eventDetail,
  outcomeDisplay,
  sourceDetail,
  sourceLabel,
} from "../visits/visitFormat";
import { formatDateTime } from "../../format";
import { EnquiryExclusionButton, SourceMark } from "../visits/VisitDetails";
import type { EnquiryOutcome } from "../visits/enquiryOutcomes";
import type { JourneyExclusions } from "./useJourneyExclusions";
import { enquiryPath, formatElapsed, type VisitorJourney } from "./visitorJourney";
import { plural, outcomeTone } from "./journeyFormat";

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
