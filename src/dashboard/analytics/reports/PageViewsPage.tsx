import type { CSSProperties } from "react";
import {
  ArrowLeft,
  Radio,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { PageViewsAnalyticsReport } from "../../../shared/reporting/reports";
import { privateRoutePaths } from "../../../app/routes";
import { ReportDateRangeForm } from "./AnalyticsControls";
import { AnalyticsShell, ReportState } from "../AnalyticsShell";
import { formatActiveTime } from "../visits/visitFormat";
import { formatDate } from "../../format";
import { useRangeReport } from "./useRangeReport";

function PageViewsReport({
  includeBots,
  onRangeChange,
  report,
  todayKey,
}: {
  includeBots: boolean;
  onRangeChange: (startDate: string, endDate: string) => void;
  report: PageViewsAnalyticsReport;
  todayKey: string;
}) {
  const routePeak = Math.max(...report.routes.map((route) => route.pageViews), 1);
  const averagePages = report.totalVisits
    ? (report.totalPageViews / report.totalVisits).toFixed(1)
    : "0.0";
  const dailyParams = new URLSearchParams();
  if (report.endDate !== todayKey) dailyParams.set("date", report.endDate);
  if (includeBots) dailyParams.set("bots", "include");
  const dailyQuery = dailyParams.toString();
  const dailyPath = `${privateRoutePaths.analytics}${dailyQuery ? `?${dailyQuery}` : ""}`;

  return (
    <>
      <section
        className="signal-report__overview signal-report__overview--range"
        aria-labelledby="page-view-report-title"
      >
        <div className="signal-report__intro">
          <Link className="page-view-report__back" to={dailyPath}>
            <ArrowLeft aria-hidden="true" size={16} /> Back to daily
          </Link>
          <p className="signal-kicker">Route breakdown</p>
          <h1 id="page-view-report-title">Page views</h1>
          <p>
            {report.startDate === report.endDate
              ? formatDate(report.startDate)
              : `${formatDate(report.startDate, true)} to ${formatDate(report.endDate, true)}`}
          </p>
        </div>

        <ReportDateRangeForm
          endDate={report.endDate}
          onRangeChange={onRangeChange}
          showQuickRanges
          startDate={report.startDate}
          todayKey={todayKey}
        />
      </section>

      <section
        className="signal-report__summary page-view-report__summary"
        aria-label="Page-view totals"
      >
        <div><span>Page views</span><strong>{report.totalPageViews}</strong></div>
        <div><span>Visits</span><strong>{report.totalVisits}</strong></div>
        <div><span>Avg per visit</span><strong>{averagePages}</strong></div>
        <div><span>Active time</span><strong>{formatActiveTime(report.totalActiveSeconds)}</strong></div>
      </section>

      <section className="signal-report__section" aria-labelledby="page-view-routes-title">
        <header className="signal-report__section-header">
          <div>
            <p className="signal-kicker">Most viewed first</p>
            <h2 id="page-view-routes-title">All viewed routes</h2>
          </div>
          <span>{report.routes.length} {report.routes.length === 1 ? "route" : "routes"}</span>
        </header>

        {report.routes.length ? (
          <div
            aria-label="Page-view routes. Scroll horizontally to see every column."
            className="signal-report__table-wrap"
            role="region"
            tabIndex={0}
          >
            <table className="signal-report__table page-view-report__table">
              <caption className="signal-visually-hidden">
                Routes ranked by page views, including share of views, visits and average active time
              </caption>
              <thead>
                <tr>
                  <th aria-label="Rank" scope="col">#</th>
                  <th scope="col">Route</th>
                  <th scope="col">Share</th>
                  <th scope="col">Views</th>
                  <th scope="col">Visits</th>
                  <th scope="col">Avg active</th>
                </tr>
              </thead>
              <tbody>
                {report.routes.map((route, index) => {
                  const share = report.totalPageViews
                    ? Math.round((route.pageViews / report.totalPageViews) * 100)
                    : 0;
                  const barStyle = {
                    "--page-view-route-width": `${(route.pageViews / routePeak) * 100}%`,
                  } as CSSProperties;

                  return (
                    <tr key={route.path}>
                      <td className="page-view-report__rank">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <th className="page-view-report__route" scope="row">
                        <strong>{route.path}</strong>
                        <i aria-hidden="true"><b style={barStyle} /></i>
                      </th>
                      <td className="page-view-report__share">{share}%</td>
                      <td className="page-view-report__metric">{route.pageViews}</td>
                      <td className="page-view-report__metric">{route.visits}</td>
                      <td className="page-view-report__metric">
                        {route.activeSeconds
                          ? formatActiveTime(Math.round(route.activeSeconds / route.pageViews))
                          : "\u2014"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="signal-stream__empty">
            <Radio aria-hidden="true" size={30} />
            <h3>No page views recorded</h3>
            <p>No routes were viewed in this date range.</p>
          </div>
        )}
      </section>

      <p className="signal-footnote">
        Totals use visits that began in the selected Australia/Perth date range. Active time counts
        seconds while a page is visible. {includeBots
          ? "Bot visits are included."
          : "Identified bot visits are excluded."}
      </p>
    </>
  );
}

export default function PageViewsPage() {
  const { todayKey, report, status, includeBots, updateIncludeBots, refreshReport, updateRange } = useRangeReport("pageViews");

  return (
    <AnalyticsShell
      title="Page views"
      includeBots={includeBots}
      onIncludeBotsChange={updateIncludeBots}
      onRefresh={refreshReport}
      status={status}
    >
      {status !== "ready" ? <ReportState onRetry={refreshReport} status={status} /> : null}
      {status === "ready" && report ? (
        <PageViewsReport
          includeBots={includeBots}
          onRangeChange={updateRange}
          report={report}
          todayKey={todayKey}
        />
      ) : null}
    </AnalyticsShell>
  );
}
