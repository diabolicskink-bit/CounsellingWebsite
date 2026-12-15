import { useEffect } from "react";
import { ChevronRight, CircleCheck, EyeOff } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  getPerthDateKey,
  type EnquiryEventType,
  type ExcludedEnquiriesReport,
  type ExcludedEnquirySummary,
  type ExcludedVisitorsReport,
  type ExcludedVisitorSummary,
} from "../../contracts/analyticsContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate, formatTime, visitorLabel } from "./analyticsFormatters";
import { AnalyticsShell, ReportState } from "./AnalyticsShell";
import useAnalyticsReport from "./useAnalyticsReport";
import useEnquiryExclusion from "./useEnquiryExclusion";
import VisitorHistory from "./VisitorHistory";

const enquiriesViewPath = `${privateRoutePaths.analyticsExcluded}?view=enquiries`;

const exclusionViews = {
  excluded: {
    title: "Excluded visitors",
    listUrl: "/api/analytics/exclusions",
    description: "Reports omit all past and future visits from these visitors.",
    instructions: "Open a visitor to review their retained history or include them in reports again.",
    empty: "Visitors excluded from their history page will appear here.",
    singular: "visitor",
    plural: "visitors",
  },
  excludedEnquiries: {
    title: "Excluded enquiries",
    listUrl: "/api/analytics/enquiry-exclusions",
    description: "These individual enquiries are left out of enquiry counts, rates and cost estimates.",
    instructions: "Open an enquiry to review its journey or restore it. Restoring an enquiry leaves any visitor exclusion in place.",
    empty: "Enquiries you exclude individually from a journey will appear here.",
    singular: "enquiry",
    plural: "enquiries",
  },
} as const;

const enquiryLabels = {
  enquiry_sent: "Form enquiry",
  email_link_clicked: "Email enquiry",
  phone_link_clicked: "Phone enquiry",
} satisfies Record<EnquiryEventType, string>;

function formatPerthDate(timestamp: string) {
  return formatDate(getPerthDateKey(new Date(timestamp)), true);
}

function formatDateTime(timestamp: string) {
  return `${formatPerthDate(timestamp)} at ${formatTime(timestamp)}`;
}

function ExcludedVisitors({
  onOpen,
  visitors,
}: {
  onOpen: (visitorId: string) => void;
  visitors: ExcludedVisitorSummary[];
}) {
  return (
    <ol className="signal-report__list excluded-visitors__list">
      {visitors.map((visitor) => (
        <li key={visitor.visitorId}>
          <button
            aria-label={`Open ${visitorLabel(visitor.visitorId)}, excluded ${formatDateTime(visitor.excludedAt)}`}
            className="signal-report__list-button"
            onClick={() => onOpen(visitor.visitorId)}
            type="button"
          >
            <span className="signal-report__status signal-report__status--excluded">
              <EyeOff aria-hidden="true" size={18} />
            </span>
            <span className="exclusions__identity">
              <strong>{visitorLabel(visitor.visitorId)}</strong>
              <small>Excluded {formatDateTime(visitor.excludedAt)}</small>
            </span>
            <span className="exclusions__detail excluded-visitors__first">
              <small>First seen</small>
              <strong>{formatPerthDate(visitor.firstSeenAt)}</strong>
            </span>
            <span className="exclusions__detail excluded-visitors__latest">
              <small>Most recent</small>
              <strong>{formatPerthDate(visitor.latestSeenAt)}</strong>
            </span>
            <span className="excluded-visitors__visits">
              <strong>{String(visitor.totalVisits).padStart(2, "0")}</strong>
              <small>{visitor.totalVisits === 1 ? "visit" : "visits"}</small>
            </span>
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </li>
      ))}
    </ol>
  );
}

function ExcludedEnquiries({
  enquiries,
  onOpen,
}: {
  enquiries: ExcludedEnquirySummary[];
  onOpen: (enquiry: ExcludedEnquirySummary) => void;
}) {
  return (
    <ol className="signal-report__list excluded-enquiries__list">
      {enquiries.map((enquiry) => (
        <li key={enquiry.eventId}>
          <button
            className="signal-report__list-button"
            onClick={() => onOpen(enquiry)}
            type="button"
          >
            <span className="signal-report__status signal-report__status--excluded">
              <EyeOff aria-hidden="true" size={18} />
            </span>
            <span className="exclusions__identity">
              <strong>{enquiryLabels[enquiry.eventType]}</strong>
              <small>{formatDateTime(enquiry.occurredAt)}</small>
            </span>
            <span className="exclusions__detail excluded-enquiries__visitor">
              <strong>{visitorLabel(enquiry.visitorId)}</strong>
              {enquiry.isVisitorExcluded ? <small>Visitor also excluded</small> : null}
            </span>
            <span className="exclusions__detail excluded-enquiries__date">
              <small>Excluded</small>
              <strong>{formatDateTime(enquiry.excludedAt)}</strong>
            </span>
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </li>
      ))}
    </ol>
  );
}

function ExclusionList({
  onOpenEnquiry,
  onOpenVisitor,
  report,
}: {
  onOpenEnquiry: (enquiry: ExcludedEnquirySummary) => void;
  onOpenVisitor: (visitorId: string) => void;
  report: ExcludedVisitorsReport | ExcludedEnquiriesReport;
}) {
  const view = exclusionViews[report.type];
  const count = report.type === "excluded" ? report.visitors.length : report.enquiries.length;
  const label = count === 1 ? view.singular : view.plural;

  return (
    <>
      <section className="signal-report__overview" aria-labelledby="exclusions-title">
        <div className="signal-report__intro">
          <h1 id="exclusions-title">{view.title}</h1>
          <p>{view.description}</p>
        </div>
        <div className="exclusions__count" aria-label={`${count} excluded ${label}`}>
          <EyeOff aria-hidden="true" size={20} />
          <strong>{String(count).padStart(2, "0")}</strong>
          <span>{label}</span>
        </div>
      </section>
      <section className="signal-report__section" aria-labelledby="exclusions-list-title">
        <header className="signal-report__section-header">
          <div>
            <p className="signal-kicker">Newest exclusion first</p>
            <h2 id="exclusions-list-title">Manage exclusions</h2>
          </div>
          <p>{view.instructions}</p>
        </header>
        {count === 0 ? (
          <div className="signal-stream__empty">
            <CircleCheck aria-hidden="true" size={30} />
            <h3>No excluded {view.plural}</h3>
            <p>{view.empty}</p>
          </div>
        ) : report.type === "excludedEnquiries" ? (
          <ExcludedEnquiries enquiries={report.enquiries} onOpen={onOpenEnquiry} />
        ) : (
          <ExcludedVisitors onOpen={onOpenVisitor} visitors={report.visitors} />
        )}
      </section>
    </>
  );
}

export default function ExcludedAnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const showEnquiries = searchParams.get("view") === "enquiries";
  const requestedVisitorId = searchParams.get("visitor");
  const focusedVisitId = searchParams.get("visit");
  const focusedEventId = searchParams.get("event");
  const listType = showEnquiries ? "excludedEnquiries" : "excluded";
  const view = exclusionViews[listType];
  const requestUrl = requestedVisitorId
    ? `/api/analytics?visitor=${encodeURIComponent(requestedVisitorId)}`
    : view.listUrl;
  const { report, retry, status } = useAnalyticsReport(requestUrl, requestedVisitorId ? "visitor" : listType);
  const { enquiryExclusion, exclusionError } = useEnquiryExclusion(retry);

  useDocumentMetadata(
    `${view.title} | Vive Analytics`,
    "Private visitor and enquiry exclusions for Vive Counselling analytics.",
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [requestedVisitorId, showEnquiries]);

  function openVisitor(visitorId: string) {
    setSearchParams({ visitor: visitorId });
  }

  function openEnquiry({ eventId, visitId, visitorId }: ExcludedEnquirySummary) {
    setSearchParams({ view: "enquiries", event: eventId, visit: visitId, visitor: visitorId });
  }

  function closeVisitor() {
    setSearchParams(showEnquiries ? { view: "enquiries" } : {});
  }

  return (
    <AnalyticsShell
      detailTitle={requestedVisitorId
        ? (focusedEventId ? "Enquiry journey" : "Visitor history")
        : view.title}
      includeBots={false}
      onRefresh={retry}
      showBotControl={false}
      status={status}
    >
      {!requestedVisitorId ? (
        <nav className="signal-views exclusions__views" aria-label="Exclusion type">
          <Link aria-current={!showEnquiries ? "page" : undefined} to={privateRoutePaths.analyticsExcluded}>
            Visitors
          </Link>
          <Link aria-current={showEnquiries ? "page" : undefined} to={enquiriesViewPath}>
            Enquiries
          </Link>
        </nav>
      ) : null}
      {showEnquiries && exclusionError ? <p className="signal-exclusion-error" role="alert">{exclusionError}</p> : null}
      {status !== "ready" ? (
        <ReportState onRetry={retry} status={status} />
      ) : report?.type === "visitor" ? (
        <VisitorHistory
          backLabel={`excluded ${view.plural}`}
          enquiryExclusion={showEnquiries ? enquiryExclusion : undefined}
          focusedEventId={focusedEventId}
          focusedVisitId={focusedVisitId}
          includeBots
          onBack={closeVisitor}
          report={report}
        />
      ) : report ? (
        <ExclusionList onOpenEnquiry={openEnquiry} onOpenVisitor={openVisitor} report={report} />
      ) : null}
    </AnalyticsShell>
  );
}
