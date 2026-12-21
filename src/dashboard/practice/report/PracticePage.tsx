import { useCallback } from "react";
import {
  ArrowUpRight, CalendarCheck2, ChartColumn, ChartNoAxesCombined, Globe2, LoaderCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import type { PracticePeriod } from "../../../shared/practicePeriod";
import type { PracticeAnalyticsReport, WebsiteActivityTotals } from "../../../shared/reporting/reports";
import { appointmentsApiUrls, historyPeriod } from "../../../shared/zanda/api";
import { readContinuityReport } from "../../../shared/zanda/continuity";
import { maxHistoryMonths, readContinuityHistory, type HistoryPeriod } from "../../../shared/zanda/continuityHistory";
import { readPracticeReport, type PracticeReport } from "../../../shared/zanda/practiceReport";
import useAnalyticsReport from "../../analytics/reports/useAnalyticsReport";
import { DashboardShell } from "../../DashboardShell";
import { plural, shiftDateKey, shiftMonthKey } from "../../format";
import { useContinuityResource } from "../ContinuityDiagnostics";
import useZandaResource from "../useZandaResource";
import { ContinuityHistoryView, HistoryPicker } from "./ContinuityHistory";
import { Attendance, Continuity, SessionMix } from "./PracticeDetails";
import { Change, PracticeTrend } from "./PracticeTrend";
import { PeriodPicker, useReportPeriod } from "./ReportPeriod";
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

const reportViews = [
  { key: "summary", label: "Summary", icon: ChartNoAxesCombined, loading: "Checking appointments, invoices and payments…" },
  { key: "retention", label: "Retention", icon: CalendarCheck2, loading: "Following clients from their first flagged session…" },
  { key: "history", label: "History", icon: ChartColumn, loading: "Reading monthly sessions and linked invoices…" },
] as const;
type ReportView = typeof reportViews[number];

/** Retention and History share months so the same flagged starts can be explored in either report. */
export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const picker = useReportPeriod();
  const { today } = picker;
  const view = reportViews.find(item => item.key === params.get("view")) ?? reportViews[0];
  const yesterday = shiftDateKey(today, -1);
  const history = historyPeriod(params.get("from"), params.get("to"), today)
    ?? { start: `${shiftMonthKey(yesterday.slice(0, 7), 1 - maxHistoryMonths)}-01`, end: yesterday };
  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) next.set(key, value);
    setParams(next);
  };
  return <Reports key={today} view={view} history={history} picker={picker} onChange={change} />;
}

type ReportsProps = {
  view: ReportView;
  history: HistoryPeriod;
  picker: ReturnType<typeof useReportPeriod>;
  onChange: (values: Record<string, string>) => void;
};

function Reports({ view: { key: view, loading }, history, picker, onChange }: ReportsProps) {
  const { period, today } = picker;
  const { start, end } = period;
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

  return <DashboardShell title="Reports" status={status} onRefresh={refresh}>
    <div className="practice-report continuity">
      <header className="practice-heading">
        <h1>Reports</h1>
        <div className="practice-ranges continuity-tabs">
          {reportViews.map(({ key, label, icon: Icon }) => <button type="button" key={key}
            aria-pressed={view === key} onClick={() => view !== key && onChange({ view: key })}><Icon size={16} />{label}</button>)}
        </div>
      </header>
      {view !== "summary"
        ? <HistoryPicker key={view} period={history} today={today} starts={view === "retention"}
          onChange={({ start, end }) => onChange({ from: start, to: end })} />
        : <PeriodPicker period={period} today={today} onChange={(start, end) => onChange({ start, end })} />}
      {selected.status !== "ready" && diagnostics}
      {!selected.data && <section className="practice-panel practice-status">
        {selected.status === "loading" ? <><LoaderCircle size={20} /> {loading}</>
          : <><span>Couldn’t load this report. {selected.explanation}</span>
            <button type="button" onClick={selected.retry}>Try again</button></>}
      </section>}
      {view === "summary" && <>
        {summary.data && <PracticeSummary report={summary.data} period={period} />}
        <WebsiteActivity website={website} period={period} cutoff={websiteCutoff} />
      </>}
      {view === "retention" && retention.data && <Retention report={retention.data} />}
      {view === "history" && historyReport.data && <ContinuityHistoryView report={historyReport.data} />}
      {selected.status === "ready" && diagnostics}
    </div>
  </DashboardShell>;
}

function PracticeSummary({ report, period }: { report: PracticeReport; period: PracticePeriod }) {
  return <>
    <PracticeTrend key={`${period.start}-${period.end}`} report={report} period={period} />
    <SessionMix report={report} />
    <div className="practice-pair">
      <Continuity report={report} />
      <Attendance report={report} />
    </div>
  </>;
}

function WebsiteActivity({ website, period, cutoff }: {
  website: ReturnType<typeof useAnalyticsReport<"practice">>; period: PracticePeriod; cutoff: string;
}) {
  const { start, end, previousStart } = period;
  return <section className="practice-panel practice-website">
    <div className="practice-line">
      <h2><Globe2 size={19} /> Website enquiries</h2>
      {start >= cutoff && <Link to={`${privateRoutePaths.analyticsReferrers}?start=${start}&end=${end}`}>Traffic sources <ArrowUpRight size={15} /></Link>}
    </div>
    {start < cutoff ? <p className="practice-note">This period extends beyond the 12 months of retained website data.</p>
      : website.report?.startDate === start && website.report.endDate === end
        ? <WebsiteNumbers report={website.report} compare={previousStart >= cutoff} />
        : <div className="practice-status">{website.status === "loading" ? "Loading website activity…" : <>
          <span>Website activity unavailable.</span><button type="button" onClick={website.retry}>Try again</button>
        </>}</div>}
  </section>;
}
