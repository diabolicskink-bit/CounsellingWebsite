import { useCallback, useLayoutEffect } from "react";
import {
  ArrowUpRight, CalendarCheck2, ChartColumn, ChartNoAxesCombined, Globe2, LoaderCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import { getPerthDateKey } from "../../../shared/dates";
import type { PracticePeriod } from "../../../shared/practicePeriod";
import type { PracticeAnalyticsReport, WebsiteActivityTotals } from "../../../shared/reporting/reports";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { readContinuityReport } from "../../../shared/zanda/continuity";
import { readContinuityHistory } from "../../../shared/zanda/continuityHistory";
import { readPracticeReport, type PracticeReport } from "../../../shared/zanda/practiceReport";
import { reviewDaysBack } from "../../../shared/zanda/session";
import useAnalyticsReport from "../../analytics/reports/useAnalyticsReport";
import { DashboardShell } from "../../DashboardShell";
import { formatMonth, plural, shiftDateKey } from "../../format";
import useNow from "../../useNow";
import { useContinuityResource } from "../ContinuityDiagnostics";
import useZandaResource from "../useZandaResource";
import { ContinuityHistoryView } from "./ContinuityHistory";
import { Attendance, Continuity, SessionMix } from "./PracticeDetails";
import { Change, PracticeTrend } from "./PracticeTrend";
import { reportPeriods, reportSearch, reportView } from "./reportNavigation";
import { ReportPeriod } from "./ReportPeriod";
import { Retention } from "./Retention";
import "./practice.css";
import "./continuity.css";
import "./retention.css";

function enquiries(totals: WebsiteActivityTotals) {
  return totals.forms + totals.phoneClicks + totals.emailClicks;
}

function WebsiteNumbers({ report, compare }: { report: PracticeAnalyticsReport; compare: boolean }) {
  const { current, previous } = report;
  const rows = [
    ["Visitors", current.visitors, previous.visitors],
    ["Visits", current.visits, previous.visits],
    ["Paid visits", current.paid, previous.paid],
    ["Enquiries", enquiries(current), enquiries(previous)],
  ] as const;
  return (
    <>
      <div className="practice-web-stats">
        {rows.map(([label, value, prior]) => <div key={label}>
          <span>{label}</span><strong>{value}</strong>
          {compare && <Change value={value} prior={prior} />}
        </div>)}
      </div>
      <p className="practice-takeaway">
        {plural(current.forms, "form sent", "forms sent")} · {plural(current.emailClicks, "email click")} · {plural(current.phoneClicks, "phone click")}
        {current.failures > 0 && ` · ${plural(current.failures, "failed form send")}`}
      </p>
      <p className="practice-note">
        Enquiries count form sends and contact clicks. Website visitors aren’t matched to Zanda clients. Paid visits exclude repeat visits from the same ad click.
        {!compare && " The previous period extends beyond the 12 months of retained website data."}
      </p>
    </>
  );
}

const reportViews = {
  summary: {
    label: "Summary", icon: ChartNoAxesCombined, loading: "Checking appointments, invoices and payments…",
    description: "Compare sessions, attendance, fees and website enquiries.",
  },
  retention: {
    label: "Retention", icon: CalendarCheck2, loading: "Following clients from their first flagged session…",
    description: "See who returns after an initial session and how long it takes.",
  },
  history: {
    label: "History", icon: ChartColumn, loading: "Reading monthly sessions and linked invoices…",
    description: "Track the active caseload, monthly fees and longer-term attendance.",
  },
};

export default function ReportsPage() {
  const today = getPerthDateKey(new Date(useNow()));
  return <Reports key={today} today={today} />;
}

function Reports({ today }: { today: string }) {
  const [params, setParams] = useSearchParams();
  const { period, history } = reportPeriods(params, today);
  const view = reportView(params);
  const { label, description, loading } = reportViews[view];
  const { start, end } = period;
  const activeRange = view === "summary" ? period : history;
  const selection = `${view}-${activeRange.start}-${activeRange.end}`;
  // Changing reports from a table deep in the page should land on the new title and dates.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [selection]);
  const readSummary = useCallback((body: unknown) => readPracticeReport(body, start, end), [start, end]);
  const readRetention = useCallback((body: unknown) => readContinuityReport(body, history.start, history.end),
    [history.start, history.end]);
  const readHistory = useCallback((body: unknown) => readContinuityHistory(body, history.start, history.end),
    [history.start, history.end]);
  // Each tab reads Zanda only once it is opened, then keeps its result while another tab is shown.
  const summary = useZandaResource(appointmentsApiUrls.practice(period), readSummary, { enabled: view === "summary" });
  const websiteCutoff = shiftDateKey(today, -364);
  const showWebsite = view === "summary" && start >= websiteCutoff;
  const website = useAnalyticsReport(`/api/analytics?report=practice&start=${start}&end=${end}`, "practice", { enabled: showWebsite });
  const retention = useContinuityResource(view === "retention", appointmentsApiUrls.continuity(history), readRetention);
  const historyReport = useContinuityResource(view === "history", appointmentsApiUrls.continuityHistory(history), readHistory);
  const selected = view === "summary" ? summary : view === "retention" ? retention : historyReport;
  const diagnostics = view === "retention" ? retention.diagnostics : view === "history" ? historyReport.diagnostics : null;
  const status = showWebsite && website.status === "loading" ? "loading" : selected.status;
  const refresh = () => {
    selected.retry();
    if (showWebsite) website.retry();
  };

  return <DashboardShell title={`${label} · Reports`} status={status} onRefresh={refresh}>
    <div className="practice-report">
      <header className="practice-heading">
        <div>
          <p className="dashboard-kicker">Practice reports</p>
          <h1 className="dashboard-title">{label}</h1>
          <p className="report-description">{description}</p>
        </div>
        <div className="practice-ranges report-switcher">
          {(Object.keys(reportViews) as (keyof typeof reportViews)[]).map(key => {
            const item = reportViews[key];
            return <button type="button" key={key} aria-pressed={view === key}
              onClick={() => view !== key && setParams(reportSearch(params, { view: key }))}>
              <item.icon size={16} />{item.label}
            </button>;
          })}
        </div>
      </header>
      <ReportPeriod key={selection} view={view} period={period} history={history} today={today} />
      {selected.status !== "ready" && diagnostics}
      {!selected.data && <section className="practice-panel practice-status">
        {selected.status === "loading" ? <><LoaderCircle size={20} /> {loading}</>
          : <><span>Couldn’t load this report. {selected.explanation}</span>
            <button type="button" onClick={selected.retry}>Try again</button></>}
      </section>}
      {view === "summary" && <>
        {summary.data && <PracticeSummary report={summary.data} period={period} today={today} />}
        <WebsiteActivity website={website} period={period} cutoff={websiteCutoff} />
      </>}
      {view === "retention" && retention.data && <Retention report={retention.data} />}
      {view === "history" && historyReport.data && <ContinuityHistoryView report={historyReport.data} />}
      {selected.status === "ready" && diagnostics}
    </div>
  </DashboardShell>;
}

function PracticeSummary({ report, period, today }: { report: PracticeReport; period: PracticePeriod; today: string }) {
  const recent = report.end >= shiftDateKey(today, -reviewDaysBack);
  return <>
    <PracticeTrend key={`${period.start}-${period.end}`} report={report} period={period} />
    <SessionMix report={report} recent={recent} />
    <div className="practice-pair">
      <Continuity report={report} today={today} />
      <Attendance report={report} recent={recent} />
    </div>
  </>;
}

function WebsiteActivity({ website, period, cutoff }: {
  website: ReturnType<typeof useAnalyticsReport<"practice">>; period: PracticePeriod; cutoff: string;
}) {
  const { start, end, previousStart } = period;
  const month = end.slice(0, 7);
  return <section className="practice-panel practice-website">
    <div className="practice-line">
      <h2><Globe2 size={19} /> Website enquiries</h2>
      {start >= cutoff && <div className="report-links">
        <Link to={`${privateRoutePaths.analyticsReferrers}?start=${start}&end=${end}`}>Traffic sources <ArrowUpRight size={15} /></Link>
        {start.startsWith(month) && <Link to={`${privateRoutePaths.analyticsEnquiries}?month=${month}`}>
          All {formatMonth(month)} enquiries <ArrowUpRight size={15} />
        </Link>}
      </div>}
    </div>
    {start < cutoff ? <p className="practice-note">This period extends beyond the 12 months of retained website data.</p>
      : website.report?.startDate === start && website.report.endDate === end
        ? <WebsiteNumbers report={website.report} compare={previousStart >= cutoff} />
        : <div className="practice-status">{website.status === "loading" ? "Loading website activity…" : <>
          <span>Website activity unavailable.</span><button type="button" onClick={website.retry}>Try again</button>
        </>}</div>}
  </section>;
}
