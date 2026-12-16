import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Radio } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { isAnalyticsVisitorId } from "../../shared/reporting/validation";
import type { VisitorAnalyticsReport } from "../../shared/reporting/reports";
import { privateRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { AnalyticsShell, ReportState } from "../AnalyticsShell";
import type { EnquiryOutcome } from "../visits/enquiryOutcomes";
import { journeyPath } from "./journeyNavigation";
import useAnalyticsReport from "../reports/useAnalyticsReport";
import useJourneyExclusions, { type JourneyExclusions } from "./useJourneyExclusions";
import { buildVisitorJourney, selectJourneyFocus } from "./visitorJourney";
import { JourneyEngagement } from "./JourneyEngagement";
import { JourneyEnquiries } from "./JourneyEnquiries";
import { JourneyHero, JourneyLifeline } from "./JourneyOverview";
import { JourneyVisits } from "./JourneyVisits";
import "./journey.css";

function JourneyBack({ disabled = false }: { disabled?: boolean }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const label = typeof state?.journeyReturnLabel === "string" ? state.journeyReturnLabel : null;

  function goBack() {
    // Pasted links and new tabs have no originating report in this tab.
    if (label) navigate(-1);
    else navigate(privateRoutePaths.analytics, { replace: true });
  }

  return (
    <button className="signal-back" disabled={disabled} onClick={goBack} type="button">
      <ArrowLeft aria-hidden="true" size={16} />
      Back to {label || "daily activity"}
    </button>
  );
}

function JourneyMissing() {
  return (
    <section className="signal-missing">
      <Radio aria-hidden="true" size={34} />
      <p className="signal-kicker">Visitor not found</p>
      <h1 className="signal-report-title">This visitor has no retained visits</h1>
      <JourneyBack />
    </section>
  );
}

function VisitorJourneyView({ exclusions, report }: {
  exclusions: JourneyExclusions;
  report: VisitorAnalyticsReport;
}) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const journey = useMemo(() => buildVisitorJourney(report.visits), [report.visits]);
  const { visit, outcome } = selectJourneyFocus(journey, {
    eventId: params.get("event"),
    visitId: params.get("visit"),
  });
  const [expandedVisitIds, setExpandedVisitIds] = useState(() => {
    const ids = new Set<string>();
    if (visit) ids.add(visit.id);
    if (outcome) ids.add(outcome.visit.id);
    return ids;
  });
  const scrollTarget = useRef<{ block: ScrollLogicalPosition; id: string } | null>(null);

  // The timeline is mounted only after its visit expands.
  useEffect(() => {
    const target = scrollTarget.current;
    if (!target) return;
    scrollTarget.current = null;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(target.id)?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: target.block,
    });
  }, [expandedVisitIds]);

  function toggleVisit(visitId: string) {
    setExpandedVisitIds((current) => {
      const next = new Set(current);
      if (!next.delete(visitId)) next.add(visitId);
      return next;
    });
  }

  function toggleAllVisits(expand: boolean) {
    setExpandedVisitIds(new Set(expand ? journey.visits.map(({ id }) => id) : []));
  }

  function focus(visitId: string, eventId?: string) {
    const path = journeyPath({ visitorId: report.visitorId, visitId, eventId });
    navigate(path, { replace: true, state });
  }

  function selectOutcome(selected: EnquiryOutcome) {
    focus(selected.visit.id, selected.visitEvent.id);
  }

  function showInTimeline(visitId: string, eventId?: string) {
    focus(visitId, eventId);
    scrollTarget.current = eventId
      ? { block: "center", id: `selected-event-${eventId}` }
      : { block: "start", id: `journey-visit-${visitId}` };
    setExpandedVisitIds((current) => new Set(current).add(visitId));
  }

  return (
    <>
      <JourneyBack disabled={exclusions.isSaving} />
      <JourneyHero exclusions={exclusions} journey={journey} report={report} />
      <JourneyLifeline focusedVisitId={visit?.id} journey={journey} onSelectVisit={showInTimeline} />
      {outcome ? (
        <JourneyEnquiries
          exclusions={exclusions}
          journey={journey}
          onSelectOutcome={selectOutcome}
          onShowInTimeline={() => showInTimeline(outcome.visit.id, outcome.visitEvent.id)}
          selectedOutcome={outcome}
        />
      ) : null}
      <JourneyEngagement journey={journey} onShowInTimeline={showInTimeline} />
      <JourneyVisits
        exclusions={exclusions}
        expandedVisitIds={expandedVisitIds}
        focusedVisitId={visit?.id}
        highlightedEventId={outcome?.visitEvent.id}
        journey={journey}
        onToggleAll={toggleAllVisits}
        onToggleVisit={toggleVisit}
      />

      <p className="signal-footnote">
        A journey is every retained visit from one browser, oldest first, including identified bots.
        The same person on another device or browser appears as a separate visitor.
        Active time counts visible time on each page. Phone and email enquiries are contact-link clicks,
        not confirmed calls or emails. Paid history lists paid or repeat paid visits that began before the
        enquiry. Form contents are not recorded.
      </p>
    </>
  );
}

function JourneyReport({ visitorId }: { visitorId: string }) {
  const { report, retry, status } = useAnalyticsReport(`/api/analytics?visitor=${visitorId}`, "visitor");
  const exclusions = useJourneyExclusions(retry, status === "loading");

  return (
    <AnalyticsShell detailTitle="Visitor journey" onRefresh={retry} status={exclusions.isSaving ? "loading" : status}>
      {report?.visits.length ? (
        <VisitorJourneyView exclusions={exclusions} report={report} />
      ) : status !== "ready" ? (
        <ReportState onRetry={retry} status={status} />
      ) : <JourneyMissing />}
    </AnalyticsShell>
  );
}

export default function VisitorJourneyPage() {
  const [params] = useSearchParams();
  const visitorId = params.get("visitor");
  useDocumentMetadata(
    "Visitor journey | Vive Analytics",
    "Private visitor journey for Vive Counselling analytics.",
  );

  return isAnalyticsVisitorId(visitorId) ? (
    <JourneyReport key={visitorId} visitorId={visitorId} />
  ) : (
    <AnalyticsShell detailTitle="Visitor journey" status="ready">
      <JourneyMissing />
    </AnalyticsShell>
  );
}
