import { useCallback } from "react";
import { ArrowLeft, CalendarCheck2, CalendarClock, ChartColumn, LoaderCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import { appointmentsApiUrls, historyPeriod } from "../../../shared/zanda/api";
import { readContinuityReport } from "../../../shared/zanda/continuity";
import { readContinuityHistory, type HistoryPeriod } from "../../../shared/zanda/continuityHistory";
import { readCurrentContinuity } from "../../../shared/zanda/currentContinuity";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, formatTime, shiftDateKey, shiftMonthKey } from "../../format";
import "./practice.css";
import "./continuity.css";
import { PeriodPicker, useReportPeriod } from "./ReportPeriod";
import { useContinuityResource } from "./ContinuityDiagnostics";
import { ContinuityFollowUp } from "./ContinuityFollowUp";
import { CurrentContinuityView } from "./CurrentContinuity";
import { ContinuityHistoryView, HistoryPicker } from "./ContinuityHistory";

const views = [
  { key: "today", label: "Today", icon: CalendarClock, loading: "Checking recent sessions and the next six weeks…" },
  { key: "history", label: "History", icon: ChartColumn, loading: "Reading monthly sessions and linked invoices…" },
  { key: "follow-up", label: "Follow-up", icon: CalendarCheck2, loading: "Checking sessions and later bookings…" },
] as const;
type View = typeof views[number];

export default function ContinuityPage() {
  const [params, setParams] = useSearchParams();
  const picker = useReportPeriod();
  const { today } = picker;
  const view = views.find(item => item.key === params.get("view")) ?? views[0];
  const yesterday = shiftDateKey(today, -1);
  const history = historyPeriod(params.get("from"), params.get("to"), today)
    ?? { start: `${shiftMonthKey(yesterday.slice(0, 7), -11)}-01`, end: yesterday };
  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) next.set(key, value);
    setParams(next);
  };
  return <ContinuityDashboard key={today} view={view} today={today} history={history}
    picker={picker} onChange={change} />;
}

type DashboardProps = {
  view: View;
  today: string;
  history: HistoryPeriod;
  picker: ReturnType<typeof useReportPeriod>;
  onChange: (values: Record<string, string>) => void;
};

function ContinuityDashboard({ view: { key: view, loading }, today, history, picker, onChange }: DashboardProps) {
  const { start, end } = picker.period;
  const readFollowUp = useCallback((body: unknown) => readContinuityReport(body, start, end), [start, end]);
  const readHistory = useCallback((body: unknown) => readContinuityHistory(body, history.start, history.end),
    [history.start, history.end]);
  const current = useContinuityResource(view === "today", appointmentsApiUrls.currentContinuity, readCurrentContinuity);
  const past = useContinuityResource(view === "history", appointmentsApiUrls.continuityHistory(history), readHistory);
  const follow = useContinuityResource(view === "follow-up", appointmentsApiUrls.continuity(picker.period), readFollowUp);
  const { data, retry, status, explanation, diagnostics } = view === "today" ? current : view === "history" ? past : follow;

  return <DashboardShell title="Client continuity" status={status} onRefresh={retry}>
    <div className="practice-report continuity">
      <Link to={`${privateRoutePaths.practice}?start=${start}&end=${end}`}><ArrowLeft size={15} /> Practice report</Link>
      <header className="practice-heading">
        <h1>Client continuity</h1>
        <div className="practice-ranges continuity-tabs">
          {views.map(({ key, label, icon: Icon }) => <button type="button" key={key}
            aria-pressed={view === key} onClick={() => view !== key && onChange({ view: key })}><Icon size={16} />{label}</button>)}
        </div>
        {view === "today" && <small className="continuity-asof">
          {formatDate(today)} · {current.data && `As of ${formatTime(new Date(current.data.asOf).toISOString())} `}Perth
        </small>}
      </header>
      {view === "history" && <HistoryPicker period={history} today={today}
        onChange={({ start, end }) => onChange({ from: start, to: end })} />}
      {view === "follow-up" && <PeriodPicker {...picker} onChange={(start, end) => onChange({ start, end })} />}
      {status !== "ready" && diagnostics}
      {!data && <section className="practice-panel practice-status">
        {status === "loading" ? <><LoaderCircle size={20} /> {loading}</>
          : <><span>Couldn’t load client continuity. {explanation}</span>
            <button type="button" onClick={retry}>Try again</button></>}
      </section>}
      {current.data && <div className="continuity-today" hidden={view !== "today"}>
        <CurrentContinuityView key={current.data.asOf} report={current.data} onCheckRemaining={current.reload} />
      </div>}
      {view === "history" && past.data && <ContinuityHistoryView report={past.data} />}
      {view === "follow-up" && follow.data && <ContinuityFollowUp report={follow.data} />}
      {status === "ready" && diagnostics}
    </div>
  </DashboardShell>;
}
