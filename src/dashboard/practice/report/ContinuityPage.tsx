import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CalendarCheck2, CalendarClock, ChartColumn, LoaderCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import { appointmentsApiPath, appointmentsApiUrls, historyPeriod } from "../../../shared/zanda/api";
import { readContinuityReport } from "../../../shared/zanda/continuity";
import { readContinuityHistory, type HistoryPeriod } from "../../../shared/zanda/continuityHistory";
import { readCurrentContinuity } from "../../../shared/zanda/currentContinuity";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, formatTime, shiftDateKey, shiftMonthKey } from "../../format";
import useZandaResource from "../useZandaResource";
import "./practice.css";
import "./continuity.css";
import { PeriodPicker, useReportPeriod } from "./ReportPeriod";
import { ContinuityFollowUp } from "./ContinuityFollowUp";
import { CurrentContinuityView } from "./CurrentContinuity";
import { ContinuityHistoryView, HistoryPicker } from "./ContinuityHistory";

type Trace = { token: string; start: number; lines: string[] };

function Diagnostics({ trace, status }: { trace: Trace; status: string }) {
  const [server, setServer] = useState("Waiting for the Vite trace…");
  const [copied, setCopied] = useState(false);
  const { token, start, lines } = trace;
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function poll() {
      let summary: string;
      try {
        const response = await fetch(`${appointmentsApiPath}?continuityTrace=1`, {
          cache: "no-store", headers: { "x-continuity-trace": token }, signal: AbortSignal.timeout(2500),
        });
        const data = await response.json().catch(() => null);
        summary = response.ok && Array.isArray(data?.lines) ? data.lines.join("\n")
          : `No matching Vite trace · HTTP ${response.status}`;
      } catch {
        summary = "Trace lookup failed or timed out";
      }
      if (stopped) return;
      setServer(summary);
      if (status === "loading") timer = window.setTimeout(poll, 1500);
    }
    void poll();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [token, status]);
  const text = [`Continuity · local development · ${status}`, new Date(start).toISOString(),
    "Browser", ...lines, "", "Vite / Zanda", server].join("\n");
  return <details className="practice-panel" open={status !== "ready"}>
    <summary style={{ cursor: "pointer" }}>Continuity diagnostics · {status}</summary>
    <pre style={{ whiteSpace: "pre-wrap", fontSize: ".8rem", userSelect: "text" }}>{text}</pre>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); }
      catch { setCopied(false); }
    }}>{copied ? "Copied" : "Copy diagnostics"}</button>
  </details>;
}

function useContinuityResource<T>(enabled: boolean, url: string, read: (body: unknown) => T | undefined) {
  const [trace, setTrace] = useState<Trace>();
  const beginTrace = useCallback((refresh: boolean) => {
    const token = crypto.randomUUID();
    const start = Date.now();
    setTrace({ token, start, lines: [`+0 ms  Sending ${refresh ? "refresh" : "initial"} request`] });
    return {
      headers: { "x-continuity-trace": token },
      log(event: string) {
        setTrace(last => last?.token === token
          ? { ...last, lines: [...last.lines, `+${Date.now() - start} ms  ${event}`] } : last);
      },
    };
  }, []);
  const resource = useZandaResource(url, read, false, { enabled, beginTrace: import.meta.env.DEV ? beginTrace : undefined });
  const diagnostics = import.meta.env.DEV && trace && <Diagnostics key={trace.token} trace={trace} status={resource.status} />;
  return { ...resource, diagnostics };
}

const views = [
  { key: "today", label: "Today", icon: CalendarClock },
  { key: "history", label: "History", icon: ChartColumn },
  { key: "follow-up", label: "Follow-up", icon: CalendarCheck2 },
] as const;

export default function ContinuityPage() {
  const [params, setParams] = useSearchParams();
  const picker = useReportPeriod();
  const { today } = picker;
  const view = views.find(item => item.key === params.get("view"))?.key ?? "today";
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
  view: typeof views[number]["key"];
  today: string;
  history: HistoryPeriod;
  picker: ReturnType<typeof useReportPeriod>;
  onChange: (values: Record<string, string>) => void;
};

function ContinuityDashboard({ view, today, history, picker, onChange }: DashboardProps) {
  const { start, end } = picker.period;
  const readFollowUp = useCallback((body: unknown) => readContinuityReport(body, start, end), [start, end]);
  const readHistory = useCallback((body: unknown) => readContinuityHistory(body, history.start, history.end),
    [history.start, history.end]);
  const current = useContinuityResource(view === "today", appointmentsApiUrls.currentContinuity, readCurrentContinuity);
  const past = useContinuityResource(view === "history", appointmentsApiUrls.continuityHistory(history), readHistory);
  const follow = useContinuityResource(view === "follow-up", appointmentsApiUrls.continuity(picker.period), readFollowUp);
  const { data, retry, status, explanation, diagnostics } = view === "today" ? current : view === "history" ? past : follow;
  const loading = view === "history" ? "Reading monthly sessions and linked invoices…"
    : view === "today" ? "Checking recent sessions and the next six weeks…" : "Checking sessions and later bookings…";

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
