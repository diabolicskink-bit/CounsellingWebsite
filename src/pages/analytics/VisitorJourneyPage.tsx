import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Radio } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { isAnalyticsVisitorId, type VisitorAnalyticsReport } from "../../contracts/analyticsContract";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { AnalyticsShell, ReportState } from "./AnalyticsShell";
import { readJourneyReturn, type JourneyReturn } from "./journeyNavigation";
import useAnalyticsReport from "./useAnalyticsReport";
import useEnquiryExclusion from "./useEnquiryExclusion";
import useVisitorExclusion from "./useVisitorExclusion";
import { buildVisitorJourney, selectJourneyFocus, type JourneyOutcome } from "./visitorJourney";
import {
  JourneyEngagement,
  JourneyEnquiries,
  JourneyHero,
  JourneyLifeline,
  JourneyVisits,
  type JourneyEnquiryControls,
} from "./VisitorJourneySections";

type JourneyFocusChange = {
  eventId?: string;
  visitId: string;
};

function JourneyMissing({ journeyReturn, onBack }: { journeyReturn: JourneyReturn; onBack: () => void }) {
  return (
    <section className="signal-missing">
      <Radio aria-hidden="true" size={34} />
      <p className="signal-kicker">Visitor not found</p>
      <h1>This visitor has no retained visits</h1>
      <button onClick={onBack} type="button">
        <ArrowLeft aria-hidden="true" size={17} /> Back to {journeyReturn.label}
      </button>
    </section>
  );
}

function VisitorJourneyView({
  enquiryExclusion,
  eventId,
  isRefreshing,
  journeyReturn,
  onBack,
  onFocusChange,
  report,
  visitId,
}: {
  enquiryExclusion: ReturnType<typeof useEnquiryExclusion>;
  eventId: string | null;
  isRefreshing: boolean;
  journeyReturn: JourneyReturn;
  onBack: () => void;
  onFocusChange: (focus: JourneyFocusChange) => void;
  report: VisitorAnalyticsReport;
  visitId: string | null;
}) {
  const journey = useMemo(() => buildVisitorJourney(report.visits), [report.visits]);
  const focus = selectJourneyFocus(journey, { eventId, visitId });
  const highlightedEventId = focus.outcome?.visitEvent.id ?? null;
  const visitorExclusion = useVisitorExclusion(report);
  const [expandedVisitIds, setExpandedVisitIds] = useState<ReadonlySet<string>>(() => new Set(
    [focus.visit?.id, focus.outcome?.visit.id].filter((id): id is string => Boolean(id)),
  ));
  const [scrollTarget, setScrollTarget] = useState<{ block: ScrollLogicalPosition; id: string } | null>(null);
  const isSaving = visitorExclusion.status === "saving"
    || Boolean(enquiryExclusion.enquiryExclusion.savingEventId);
  // A refreshing report may still carry the exclusion state that was just changed.
  const enquiryControls: JourneyEnquiryControls = {
    ...enquiryExclusion.enquiryExclusion,
    disabled: isSaving || isRefreshing,
  };

  // The target renders after the focus change, so wait for it before scrolling.
  useEffect(() => {
    if (!scrollTarget) return;
    const target = document.getElementById(scrollTarget.id);
    if (!target) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: scrollTarget.block });
    setScrollTarget(null);
  }, [expandedVisitIds, highlightedEventId, scrollTarget]);

  function expandVisit(visitIdToExpand: string) {
    setExpandedVisitIds((current) => new Set(current).add(visitIdToExpand));
  }

  function toggleVisit(visitIdToToggle: string) {
    setExpandedVisitIds((current) => {
      const next = new Set(current);
      if (!next.delete(visitIdToToggle)) next.add(visitIdToToggle);
      return next;
    });
  }

  function toggleAllVisits(expand: boolean) {
    setExpandedVisitIds(new Set(expand ? journey.visits.map(({ id }) => id) : []));
  }

  function selectVisit(selectedVisitId: string) {
    onFocusChange({ visitId: selectedVisitId });
    expandVisit(selectedVisitId);
    setScrollTarget({ block: "start", id: `journey-visit-${selectedVisitId}` });
  }

  function selectOutcome({ visit, visitEvent }: JourneyOutcome) {
    onFocusChange({ eventId: visitEvent.id, visitId: visit.id });
  }

  function showInTimeline(outcome: JourneyOutcome) {
    selectOutcome(outcome);
    expandVisit(outcome.visit.id);
    setScrollTarget({ block: "center", id: `selected-event-${outcome.visitEvent.id}` });
  }

  return (
    <>
      <button className="signal-back" disabled={isSaving} onClick={onBack} type="button">
        <ArrowLeft aria-hidden="true" size={16} />
        Back to {journeyReturn.label}
      </button>
      {enquiryExclusion.exclusionError ? (
        <p className="signal-exclusion-error" role="alert">{enquiryExclusion.exclusionError}</p>
      ) : null}

      <JourneyHero
        exclusion={{ ...visitorExclusion, disabled: isSaving }}
        journey={journey}
        visitorId={report.visitorId}
      />
      <JourneyLifeline
        focusedVisitId={focus.visit?.id ?? null}
        journey={journey}
        onSelectVisit={selectVisit}
      />
      {focus.outcome ? (
        <JourneyEnquiries
          enquiryExclusion={enquiryControls}
          journey={journey}
          onSelectOutcome={selectOutcome}
          onShowInTimeline={showInTimeline}
          selectedOutcome={focus.outcome}
        />
      ) : null}
      <JourneyEngagement journey={journey} />
      <JourneyVisits
        enquiryExclusion={enquiryControls}
        expandedVisitIds={expandedVisitIds}
        focusedVisitId={focus.visit?.id ?? null}
        highlightedEventId={highlightedEventId}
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

function JourneyReport({
  eventId,
  journeyReturn,
  onBack,
  onFocusChange,
  visitId,
  visitorId,
}: {
  eventId: string | null;
  journeyReturn: JourneyReturn;
  onBack: () => void;
  onFocusChange: (focus: JourneyFocusChange) => void;
  visitId: string | null;
  visitorId: string;
}) {
  // Saves refresh the report in place, so open visits and scroll position survive them.
  const { isRefreshing, report, retry, status } = useAnalyticsReport(
    `/api/analytics?visitor=${encodeURIComponent(visitorId)}`,
    "visitor",
    { keepReportWhileRefreshing: true },
  );
  const enquiryExclusion = useEnquiryExclusion(retry);

  return (
    <AnalyticsShell
      detailTitle="Visitor journey"
      includeBots={false}
      onRefresh={retry}
      status={isRefreshing ? "loading" : status}
    >
      {status !== "ready" ? (
        <ReportState onRetry={retry} status={status} />
      ) : report?.visits.length ? (
        <VisitorJourneyView
          enquiryExclusion={enquiryExclusion}
          eventId={eventId}
          isRefreshing={isRefreshing}
          journeyReturn={journeyReturn}
          onBack={onBack}
          onFocusChange={onFocusChange}
          report={report}
          visitId={visitId}
        />
      ) : <JourneyMissing journeyReturn={journeyReturn} onBack={onBack} />}
    </AnalyticsShell>
  );
}

export default function VisitorJourneyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const journeyReturn = readJourneyReturn(location.state);
  const requestedVisitorId = searchParams.get("visitor");

  useDocumentMetadata(
    "Visitor journey | Vive Analytics",
    "Private visitor journey for Vive Counselling analytics.",
  );

  function goBack() {
    navigate(journeyReturn.path);
  }

  // Focus changes replace this entry and carry its state, so Back still reaches the report.
  function updateFocus({ eventId, visitId }: JourneyFocusChange) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("visit", visitId);
    if (eventId) nextParams.set("event", eventId);
    setSearchParams(nextParams, { replace: true, state: location.state });
  }

  if (!isAnalyticsVisitorId(requestedVisitorId)) {
    return (
      <AnalyticsShell detailTitle="Visitor journey" includeBots={false} status="ready">
        <JourneyMissing journeyReturn={journeyReturn} onBack={goBack} />
      </AnalyticsShell>
    );
  }

  return (
    <JourneyReport
      eventId={searchParams.get("event")}
      journeyReturn={journeyReturn}
      key={requestedVisitorId}
      onBack={goBack}
      onFocusChange={updateFocus}
      visitId={searchParams.get("visit")}
      visitorId={requestedVisitorId}
    />
  );
}
