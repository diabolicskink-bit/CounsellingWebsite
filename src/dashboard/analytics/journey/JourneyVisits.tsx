import { ChevronDown } from "lucide-react";
import { formatActiveTime, outcomeDisplay } from "../visits/visitFormat";
import { formatDate, formatTime } from "../../format";
import {
  BotMark,
  DeviceMark,
  LocationMark,
  SocialActionMark,
  SourceMark,
  VisitDetailPanel,
  WebDriverMark,
} from "../visits/VisitDetails";
import type { EnquiryOutcome } from "../visits/enquiryOutcomes";
import type { JourneyExclusions } from "./useJourneyExclusions";
import type { VisitorJourney } from "./visitorJourney";
import { outcomeTone, padCount } from "./journeyFormat";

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
