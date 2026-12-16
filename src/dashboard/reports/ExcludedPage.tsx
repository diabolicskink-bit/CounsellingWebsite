import { ChevronRight, CircleCheck, EyeOff } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import type {
  ExcludedEnquiriesReport,
  ExcludedEnquirySummary,
  ExcludedVisitorsReport,
  ExcludedVisitorSummary,
} from "../../shared/reporting/reports";
import { privateRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { formatDateTime, formatPerthDate } from "../format";
import { outcomeDisplay, visitorLabel } from "../visits/visitFormat";
import { AnalyticsShell, ReportState } from "../AnalyticsShell";
import { enquiryChannels } from "../visits/enquiryOutcomes";
import { journeyLink } from "../journey/journeyNavigation";
import useAnalyticsReport from "./useAnalyticsReport";

const enquiriesViewPath = `${privateRoutePaths.analyticsExcluded}?view=enquiries`;

const exclusionViews = {
  excluded: {
    title: "Excluded visitors",
    listUrl: "/api/analytics/exclusions",
    description: "Reports omit all past and future visits from these visitors.",
    instructions: "Open a visitor’s journey to review their visits or include them in reports again.",
    empty: "Visitors you exclude from a journey will appear here.",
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

function ExcludedVisitors({ visitors }: { visitors: ExcludedVisitorSummary[] }) {
  return (
    <ol className="signal-report__list excluded-visitors__list">
      {visitors.map((visitor) => (
        <li key={visitor.visitorId}>
          <Link
            aria-label={`Open ${visitorLabel(visitor.visitorId)}, excluded ${formatDateTime(visitor.excludedAt)}`}
            className="signal-report__list-link"
            {...journeyLink(visitor, "excluded visitors")}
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
          </Link>
        </li>
      ))}
    </ol>
  );
}

function ExcludedEnquiries({ enquiries }: { enquiries: ExcludedEnquirySummary[] }) {
  return (
    <ol className="signal-report__list excluded-enquiries__list">
      {enquiries.map((enquiry) => (
        <li key={enquiry.eventId}>
          <Link className="signal-report__list-link" {...journeyLink(enquiry, "excluded enquiries")}>
            <span className="signal-report__status signal-report__status--excluded">
              <EyeOff aria-hidden="true" size={18} />
            </span>
            <span className="exclusions__identity">
              <strong>{outcomeDisplay[enquiryChannels[enquiry.eventType]].label}</strong>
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
          </Link>
        </li>
      ))}
    </ol>
  );
}

function ExclusionList({ report }: { report: ExcludedVisitorsReport | ExcludedEnquiriesReport }) {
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
          <ExcludedEnquiries enquiries={report.enquiries} />
        ) : (
          <ExcludedVisitors visitors={report.visitors} />
        )}
      </section>
    </>
  );
}

export default function ExcludedPage() {
  const [searchParams] = useSearchParams();
  const showEnquiries = searchParams.get("view") === "enquiries";
  const listType = showEnquiries ? "excludedEnquiries" : "excluded";
  const view = exclusionViews[listType];
  const { report, retry, status } = useAnalyticsReport(view.listUrl, listType);

  useDocumentMetadata(
    `${view.title} | Vive Analytics`,
    "Private visitor and enquiry exclusions for Vive Counselling analytics.",
  );

  return (
    <AnalyticsShell
      detailTitle={view.title}
      onRefresh={retry}
      status={status}
    >
      <nav className="signal-views exclusions__views" aria-label="Exclusion type">
        <Link aria-current={!showEnquiries ? "page" : undefined} to={privateRoutePaths.analyticsExcluded}>
          Visitors
        </Link>
        <Link aria-current={showEnquiries ? "page" : undefined} to={enquiriesViewPath}>
          Enquiries
        </Link>
      </nav>
      {status !== "ready" ? (
        <ReportState onRetry={retry} status={status} />
      ) : report ? (
        <ExclusionList report={report} />
      ) : null}
    </AnalyticsShell>
  );
}
