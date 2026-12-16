import { useState } from "react";
import { ArrowRight, ChevronRight, Globe, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import {
  isEnquiryEventType,
  type OverviewAnalyticsDay,
  type OverviewAnalyticsReport,
} from "../../shared/reporting/reports";
import { privateRoutePaths } from "../../app/routes";
import { formatDate, parseDateKey, plural, relativeTimestamp } from "../format";
import { outcomeDisplay, sourceLabel } from "../analytics/visits/visitFormat";
import type { LoadStatus } from "../DashboardShell";
import { enquiryChannels } from "../analytics/visits/enquiryOutcomes";
import { journeyLink } from "../analytics/journey/journeyNavigation";
import { trendPeriodDays, trendPeriods } from "./websiteTrend";

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const readoutDate = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const shownEnquiries = 5;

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
        <span>{shortDate.format(parseDateKey(days[0].date))}</span>
        <span>{shortDate.format(parseDateKey(middle.date))}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}

type WebsiteProps = {
  report: OverviewAnalyticsReport | null;
  status: LoadStatus;
  retry: () => void;
  today: string;
};

export function Website({ report, status, retry, today }: WebsiteProps) {
  const head = (
    <div className="overview-card-head">
      <h2><Globe size={19} /> Website</h2>
      <span>Last {trendPeriodDays} days, against the {trendPeriodDays} before</span>
      <Link className="overview-head-link" to={privateRoutePaths.analytics}>Daily activity <ArrowRight size={14} /></Link>
    </div>
  );
  if (!report) {
    return (
      <section className="overview-card overview-website">
        {head}
        <p className="overview-note">
          {status === "loading" ? "Loading website activity…" : <>
            Website activity is unavailable. <button type="button" className="overview-link-button" onClick={retry}>Try again</button>
          </>}
        </p>
      </section>
    );
  }

  const { recent, current, previous } = trendPeriods(report.days);
  const periodStart = Date.parse(`${recent[0].date}T00:00:00+08:00`);
  const enquiries = report.enquiries.filter(event => Date.parse(event.occurredAt) >= periodStart).slice(0, shownEnquiries);
  const stats = [
    { label: "Visits", value: current.visits, previous: previous.visits },
    { label: "Paid visits", value: current.paidVisits, previous: previous.paidVisits },
    { label: "Enquiries", value: current.enquiries, previous: previous.enquiries },
  ];

  return (
    <section className="overview-card overview-website">
      {head}
      <dl className="overview-stats overview-trend-stats">
        {stats.map(stat => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}<Change current={stat.value} previous={stat.previous} /></dd>
          </div>
        ))}
      </dl>
      <VisitChart days={recent} today={today} />
      <h3 className="overview-subhead">Recent enquiries <span>{enquiries.length}</span></h3>
      {enquiries.length ? (
        <ul className="overview-enquiries">
          {enquiries.map(event => {
            const { Icon, label } = outcomeDisplay[isEnquiryEventType(event.eventType) ? enquiryChannels[event.eventType] : "failed"];
            const source = event.trafficSource === "referral" && event.referrerHost ? event.referrerHost : sourceLabel(event.trafficSource);
            return (
              <li key={event.eventId}>
                <Link className="overview-task-row" data-failed={event.eventType === "enquiry_failed"}
                  {...journeyLink(event, "Overview")}>
                  <Icon size={16} />
                  <span><strong>{label}</strong><small>{source} · {event.landingPath}</small></span>
                  <time dateTime={event.occurredAt}>{relativeTimestamp(event.occurredAt, today)}</time>
                  <ChevronRight size={16} />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="overview-note">No enquiries since {formatDate(recent[0].date, true)}.</p>}
      <p className="overview-footnote">
        Perth days, including today so far. Identified bots, excluded visitors and excluded enquiries are left out.
        Paid visits exclude repeat visits from the same ad click. Phone and email enquiries are link clicks.{" "}
        <Link to={privateRoutePaths.analyticsEnquiries}>Monthly enquiries</Link>
      </p>
    </section>
  );
}
