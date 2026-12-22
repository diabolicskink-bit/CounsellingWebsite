import { useEffect, useRef } from "react";
import { Bot, EyeOff } from "lucide-react";
import type { AnalyticsVisit, VisitorAnalyticsReport } from "../../../shared/reporting/reports";
import {
  formatActiveTime,
  formatLongActiveTime,
  outcomeDisplay,
  sourceLabel,
  visitorLabel,
} from "../visits/visitFormat";
import { formatDate, formatTime } from "../../format";
import type { JourneyExclusions } from "./useJourneyExclusions";
import {
  formatElapsed,
  isCountedEnquiry,
  journeySpanSeconds,
  returnGapSeconds,
  type VisitorJourney,
} from "./visitorJourney";
import { plural, outcomeTone, padCount } from "./journeyFormat";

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
