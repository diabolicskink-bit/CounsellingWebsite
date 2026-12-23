import { useState } from "react";
import { ArrowRight, ChevronRight, CircleX, Globe, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import {
  isPaidTrafficSource,
  type AnalyticsVisit,
  type DailyAnalyticsReport,
  type OverviewAnalyticsDay,
  type OverviewAnalyticsReport,
} from "../../shared/reporting/reports";
import { visitEventTypes } from "../../shared/visits/events";
import { privateRoutePaths } from "../../app/routes";
import { formatShortDate, formatTime, parseDateKey, plural } from "../format";
import {
  formatActiveTime,
  formatLongActiveTime,
  sourceLabel,
  summariseVisits,
  visitActiveSeconds,
  visitContactProgress,
  visitLocationCompactLabel,
  type VisitContactProgress,
} from "../analytics/visits/visitFormat";
import type { LoadStatus } from "../DashboardShell";
import { journeyLink } from "../analytics/journey/journeyNavigation";
import { trendPeriodDays, trendPeriods } from "./websiteTrend";

const readoutDate = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const shownVisits = 5;

type Loaded<Report> = { report: Report | null; status: LoadStatus; retry: () => void };

/** The smallest 1, 2 or 5 step at or above the busiest day, so the top gridline reads as a round number. */
function scaleTop(value: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return [1, 2, 5, 10].map(step => step * magnitude).find(step => step >= value) ?? value;
}

function Change({ current, previous }: { current: number; previous: number }) {
  const Icon = current > previous ? TrendingUp : current < previous ? TrendingDown : Minus;
  return <small title={`${previous} in the ${trendPeriodDays} days before`}><Icon size={13} /> from {previous}</small>;
}

function VisitChart({ days, today }: { days: OverviewAnalyticsDay[]; today: string }) {
  const [active, setActive] = useState<number>();
  const top = scaleTop(Math.max(...days.map(day => day.visits)));
  const focus = active === undefined ? undefined : days[active];
  const middle = days[Math.floor(days.length / 2)];

  return (
    <figure className="overview-chart">
      <figcaption>
        {focus ? (
          <span className="overview-readout">
            <strong>{focus.date === today ? "Today so far" : readoutDate.format(parseDateKey(focus.date))}</strong>
            {plural(focus.visits, "visit")} · {focus.paidVisits} paid · {plural(focus.enquiries, "enquiry", "enquiries")}
          </span>
        ) : (
          <span className="overview-legend">
            <span><i data-series="paid" /> Paid visits</span>
            <span><i data-series="other" /> Other visits</span>
            <span><i data-series="enquiry" /> Enquiry</span>
          </span>
        )}
      </figcaption>
      <div className="overview-plot" onMouseLeave={() => setActive(undefined)}>
        <span className="overview-gridline"><small>{top}</small></span>
        {days.map((day, index) => (
          <div key={day.date} className="overview-column" data-active={index === active} data-today={day.date === today}
            onMouseEnter={() => setActive(index)}>
            {day.enquiries > 0 && <i className="overview-enquiry-mark">{day.enquiries > 1 ? day.enquiries : null}</i>}
            <span className="overview-bar" style={{ height: `${100 * day.visits / top}%` }}>
              {day.paidVisits > 0 && <span data-series="paid" style={{ flexGrow: day.paidVisits }} />}
              {day.visits > day.paidVisits && <span data-series="other" style={{ flexGrow: day.visits - day.paidVisits }} />}
            </span>
          </div>
        ))}
      </div>
      <div className="overview-axis">
        <span>{formatShortDate(days[0].date)}</span>
        <span>{formatShortDate(middle.date)}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}

function Trend({ report, today }: { report: OverviewAnalyticsReport; today: string }) {
  const { recent, current, previous } = trendPeriods(report.days);
  const stats = [
    { label: "Visits", value: current.visits, previous: previous.visits },
    { label: "Paid visits", value: current.paidVisits, previous: previous.paidVisits },
    { label: "Enquiries", value: current.enquiries, previous: previous.enquiries },
  ];

  return <>
    <dl className="overview-stats overview-trend-stats">
      {stats.map(stat => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd>{stat.value}<Change current={stat.value} previous={stat.previous} /></dd>
        </div>
      ))}
    </dl>
    <VisitChart days={recent} today={today} />
  </>;
}

/** Paid visits show their matched keyword and referrals their host, so each row says how the visit arrived. */
function visitSource(visit: AnalyticsVisit) {
  const label = sourceLabel(visit.trafficSource);
  if (isPaidTrafficSource(visit.trafficSource)) return visit.matchedKeyword ? `${label} · ${visit.matchedKeyword}` : label;
  return visit.trafficSource === "referral" && visit.referrerHost ? visit.referrerHost : label;
}

function ContactSignal({ progress }: { progress: VisitContactProgress | null }) {
  if (!progress) return null;
  const { Icon, label, outcome } = progress;
  return <em className="overview-visit-signal" data-outcome={outcome}><Icon size={13} /> {label}</em>;
}

function VisitRow({ visit }: { visit: AnalyticsVisit }) {
  const pages = visit.pageViews.length;
  const activeSeconds = visitActiveSeconds(visit);
  const details = [
    visit.landingPath,
    visitLocationCompactLabel(visit),
    visit.visitNumber > 1 ? `Visit ${visit.visitNumber}` : "New visitor",
  ];

  return (
    <Link className="overview-task-row" {...journeyLink({ visitId: visit.id, visitorId: visit.visitorId }, "Today")}>
      <time dateTime={visit.startedAt}>{formatTime(visit.startedAt)}</time>
      <span>
        <strong>{visitSource(visit)}</strong>
        <small>{details.join(" · ")}</small>
        <ContactSignal progress={visitContactProgress(visit.events)} />
      </span>
      <span className="overview-visit-readout">
        {plural(pages, "page")}
        <small>{activeSeconds ? `${formatActiveTime(activeSeconds)} active` : "No active time"}</small>
      </span>
      <ChevronRight size={16} />
    </Link>
  );
}

/** Appears only on a day with a failed form send, so a failure stands out even when its visit is off the list. */
function FailureFlag({ visits }: { visits: AnalyticsVisit[] }) {
  const failures = visits
    .flatMap(visit => visit.events
      .filter(visitEvent => visitEvent.eventType === visitEventTypes.enquiryFailed)
      .map(visitEvent => ({ visit, visitEvent })))
    .sort((left, right) => Date.parse(left.visitEvent.occurredAt) - Date.parse(right.visitEvent.occurredAt));
  if (!failures.length) return null;

  return (
    <p className="overview-today-flag">
      <CircleX size={15} />
      <strong>{failures.length === 1 ? "A form send failed today" : `${failures.length} form sends failed today`}</strong>
      {failures.map(({ visit, visitEvent }) => (
        <Link key={visitEvent.id}
          {...journeyLink({ eventId: visitEvent.id, visitId: visit.id, visitorId: visit.visitorId }, "Today")}>
          {formatTime(visitEvent.occurredAt)}
        </Link>
      ))}
    </p>
  );
}

function TodayVisits({ report, status, retry }: Loaded<DailyAnalyticsReport>) {
  const heading = <h3 className="overview-subhead">Today so far</h3>;
  if (!report) {
    return <>
      {heading}
      <p className="overview-note">
        {status === "loading" ? "Loading today’s visits…" : <>
          Today’s visits are unavailable. <button type="button" className="overview-link-button" onClick={retry}>Try again</button>
        </>}
      </p>
    </>;
  }

  // The same visits as Daily activity's default view, which leaves out identified bots.
  const visits = report.visits.filter(visit => visit.isBot !== true);
  if (!visits.length) return <>{heading}<p className="overview-note">No visits yet today.</p></>;

  const summary = summariseVisits(visits);
  const figures = [
    { value: summary.visits, label: summary.visits === 1 ? "visit" : "visits" },
    { value: summary.paid, label: "paid" },
    { value: summary.returning, label: "returning" },
    { value: summary.pages, label: summary.pages === 1 ? "page view" : "page views" },
    { value: formatLongActiveTime(summary.activeSeconds), label: "active" },
    { value: summary.enquiries, label: summary.enquiries === 1 ? "enquiry" : "enquiries", enquiry: summary.enquiries > 0 },
  ];

  return <>
    {heading}
    <FailureFlag visits={visits} />
    <p className="overview-today-figures">
      {figures.map(({ value, label, enquiry }) => (
        <span key={label} data-enquiry={enquiry}><strong>{value}</strong> {label}</span>
      ))}
    </p>
    <p className="overview-today-pages">
      <span>Most viewed</span>
      {summary.topPages.map(page => <span key={page.path}><b>{page.path}</b> {page.count}</span>)}
    </p>
    <ul className="overview-visits">
      {visits.slice(0, shownVisits).map(visit => <li key={visit.id}><VisitRow visit={visit} /></li>)}
    </ul>
    {visits.length > shownVisits && (
      <Link className="overview-card-link" to={privateRoutePaths.analytics}>
        All {visits.length} visits today <ArrowRight size={14} />
      </Link>
    )}
  </>;
}

type WebsiteProps = {
  trend: Loaded<OverviewAnalyticsReport>;
  visits: Loaded<DailyAnalyticsReport>;
  today: string;
};

export function Website({ trend, visits, today }: WebsiteProps) {
  return (
    <section className="overview-card overview-website">
      <div className="overview-card-head">
        <h2><Globe size={19} /> Website</h2>
        <span>Last {trendPeriodDays} days, against the {trendPeriodDays} before</span>
        <Link className="overview-head-link" to={privateRoutePaths.analytics}>Daily activity <ArrowRight size={14} /></Link>
      </div>
      {trend.report ? <Trend report={trend.report} today={today} /> : (
        <p className="overview-note">
          {trend.status === "loading" ? "Checking website activity and failed forms…" : <>
            Website activity and failed form checks are unavailable. <button type="button" className="overview-link-button" onClick={trend.retry}>Try again</button>
          </>}
        </p>
      )}
      <TodayVisits {...visits} />
      <p className="overview-footnote">
        Perth days, including today so far. Counts leave out identified bots, excluded visitors and excluded enquiries.
        Paid visits exclude repeat visits from the same ad click. Phone and email enquiries are link clicks, and active
        time counts only while a page is visible.{" "}
        <Link to={privateRoutePaths.analyticsEnquiries}>Monthly enquiries</Link>
      </p>
    </section>
  );
}
