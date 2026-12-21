import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRightLeft, CalendarCheck2, Clock3, Flag, LoaderCircle, Repeat2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import { appointmentsApiPath, appointmentsApiUrls } from "../../../shared/zanda/api";
import {
  continuityGroups, initialWindowDays, readContinuityReport,
  type ContinuityReport, type FollowUp, type InitialSessions,
} from "../../../shared/zanda/continuity";
import { initialFlag, reviewDaysAhead, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, plural, shiftDateKey } from "../../format";
import useZandaResource from "../useZandaResource";
import { PeriodPicker, useReportPeriod } from "./ReportPeriod";
import "./practice.css";
import "./continuity.css";

type ReportProps = { report: ContinuityReport };
const groupTitles = {
  all: "All this period", initial: "Initial clients", continuing: "Existing · both periods",
  other: "Existing · this period only", absent: "Previous period only",
};

function percent(n: number, total: number) {
  return total ? `${Math.round(n * 100 / total)}%` : "—";
}

function Headline({ report }: ReportProps) {
  const { current, previous, overlap } = report;
  const { clients, sessions, frequency, unlinked } = current;
  const repeat = clients - frequency[0];
  const excluded = unlinked + previous.unlinked;
  const stats = [
    ["Clients seen", clients, `${previous.clients} in the previous period`],
    ["Seen again", percent(overlap, previous.clients), `${overlap} of ${previous.clients} previous clients`],
    ["Two or more sessions", percent(repeat, clients), `${repeat} of ${clients} clients this period`],
    ["Sessions per client", clients ? (sessions / clients).toFixed(1) : "—", plural(sessions, "completed session")],
  ];
  return <section className="practice-panel continuity-headline">
    <div className="continuity-metrics">
      {stats.map(([title, value, note]) => <div key={title}>
        <span>{title}</span><strong>{value}</strong><small>{note}</small>
      </div>)}
    </div>
    <p className="practice-note">
      Each Zanda profile counts once, including a shared couples profile. Only completed sessions of {reviewMinimumMinutes} minutes or longer count.
    </p>
    {excluded > 0 && <p className="practice-caution">
      Excluded {unlinked} sessions this period and {previous.unlinked} in the previous period without a single identifiable client.
    </p>}
  </section>;
}

function ClientMovement({ report }: ReportProps) {
  const { current, previous, groups, overlap } = report;
  const absent = previous.clients - overlap;
  const added = current.clients - overlap;
  return <section className="practice-panel continuity-movement">
    <h2><ArrowRightLeft size={19} /> Changes in caseload</h2>
    <div className="continuity-equation">
      <span><strong>{previous.clients}</strong> previous</span>
      <span><strong>−{absent}</strong> previous only</span>
      <span><strong>+{added}</strong> selected only</span>
      <span><strong>= {current.clients}</strong> seen this period</span>
    </div>
    {current.clients > 0 && <div className="continuity-strip">
      {continuityGroups.map(key => <i data-group={key} key={key} style={{ flex: groups[key].clients }} />)}
    </div>}
    <div className="practice-scroll">
      <table>
        <thead><tr><th>Seen this period</th><th>Clients</th><th>Share</th><th>Sessions</th><th>Clients with 2+ sessions</th></tr></thead>
        <tbody>{continuityGroups.map(key => {
          const row = groups[key];
          return <tr key={key}>
            <th scope="row"><i data-group={key} />{groupTitles[key]}</th>
            <td>{row.clients}</td><td>{percent(row.clients, current.clients)}</td>
            <td>{row.sessions}</td><td>{row.repeat}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className="practice-note">
      A client counts as initial once if a completed session this period carries the <b>{initialFlag}</b> flag.
      All other clients are grouped by whether they also attended in the previous period.
    </p>
  </section>;
}

function InitialColumn({ totals, label }: { totals: InitialSessions; label: string }) {
  const { total, observed, second, third, recent, recentReturned, recentThird, recentBooked, incomplete } = totals;
  const denominator = observed || recent;
  const steps = observed ? [second, third] : [recentReturned, recentThird];
  return <div className="continuity-starts">
    <span>{label}</span>
    <strong>{total}</strong>
    <small>{observed ? `${plural(observed, "client")} with a full ${initialWindowDays} days`
      : recent ? `So far · ${plural(recent, "client")} still within ${initialWindowDays} days` : "No starts with complete follow-up"}</small>
    {denominator > 0 && steps.map((n, index) => (
      <div key={index} className="continuity-step">
        <div><span>{index ? "Third session" : "Second session"}</span>
          <b>{n} of {denominator}{observed > 0 && ` · ${percent(n, observed)}`}</b>
        </div>
        <div className="continuity-track"><i style={{ width: percent(n, denominator) }} /></div>
      </div>
    ))}
    {recent > 0 && <p className="practice-note">
      {observed > 0 && <><b>{recentReturned} of {recent}</b> more recent starts have already returned. </>}
      {recentBooked} booked for a second session and {recent - recentBooked - recentReturned} yet to rebook within the window.
    </p>}
    {incomplete > 0 && <p className="practice-caution">Follow-up data incomplete for {plural(incomplete, "client")}.</p>}
  </div>;
}

function InitialAppointments({ report }: ReportProps) {
  return <section className="practice-panel">
    <h2><Flag size={19} /> After an initial appointment</h2>
    <p className="practice-note">
      How many clients attended a second or third session within {initialWindowDays} days of a session marked <b>{initialFlag}</b>?
    </p>
    <div className="continuity-initials">
      <InitialColumn totals={report.current.initials} label="Selected period" />
      <InitialColumn totals={report.previous.initials} label="Previous period" />
    </div>
    <p className="practice-note">
      The first flagged completion per client in each period starts the clock. Percentages only include clients with the full window and recorded outcomes.
    </p>
  </section>;
}

const outcomes = [
  ["attended", "Attended again"], ["booked", "Booked ahead"], ["unresolved", "Outcome missing"], ["none", "No later session"],
] as const;

function FollowUpPanel({ report }: ReportProps) {
  const { after, end } = report;
  const [filter, setFilter] = useState<keyof typeof groupTitles>("all");
  if (!after) return <section className="practice-panel">
    <h2><CalendarCheck2 size={19} /> Six weeks after the period</h2>
    <p className="practice-caution">Later appointments are unavailable. Refresh the report to try again.</p>
  </section>;
  const all: FollowUp = { attended: 0, booked: 0, unresolved: 0, none: 0 };
  for (const [name] of outcomes) {
    for (const group of continuityGroups) all[name] += after[group][name];
  }
  const series = { all, ...after };
  const selected = series[filter];
  const groupSize = (row: FollowUp) => outcomes.reduce((sum, [key]) => sum + row[key], 0);
  const total = groupSize(selected);
  const options = ["all", ...continuityGroups, "absent"] as const;
  return <section className="practice-panel">
    <div className="practice-line">
      <h2><CalendarCheck2 size={19} /> Six weeks after the period</h2>
      <small>{formatDate(shiftDateKey(end, 1), true)} – {formatDate(shiftDateKey(end, reviewDaysAhead), true)}</small>
    </div>
    <div className="continuity-filters">
      {options.map(key => {
        const count = groupSize(series[key]);
        return (count > 0 || key === "all") && <button key={key} type="button" aria-pressed={filter === key}
          onClick={() => setFilter(key)}>{groupTitles[key]} · {count}</button>;
      })}
    </div>
    {total > 0 ? <>
      <div className="continuity-strip">
        {outcomes.map(([key]) => <i key={key} data-outcome={key} style={{ flex: selected[key] }} />)}
      </div>
      <div className="continuity-metrics">
        {outcomes.map(([key, title]) => <div key={key}>
          <span><i data-outcome={key} />{title}</span>
          <strong>{selected[key]}</strong>
          <small>{percent(selected[key], total)} of {total}</small>
        </div>)}
      </div>
    </> : <p className="practice-note">No clients in this group.</p>}
    <p className="practice-note">
      Each client counts once in the six weeks after the selected dates. “Booked ahead” means a booking is still to come or underway and no session has been completed in those weeks.
      A gap in bookings can also mean planned time away or the end of counselling.
    </p>
  </section>;
}

function Distributions({ report }: ReportProps) {
  const { current, previous, gaps } = report;
  const maximum = Math.max(1, ...current.frequency, ...previous.frequency);
  const intervals = gaps.counts.reduce((sum, n) => sum + n, 0);
  return <div className="practice-pair">
    <section className="practice-panel">
      <div className="practice-line">
        <h2><Repeat2 size={19} /> Sessions per client</h2>
        <div className="practice-legend"><span>Selected</span><span>Previous</span></div>
      </div>
      <div className="continuity-bars">
        {current.frequency.map((n, i) => <div key={i}>
          <span>{i === 4 ? "5+ sessions" : plural(i + 1, "session")}</span>
          <div><i style={{ width: percent(n, maximum) }} /><i style={{ width: percent(previous.frequency[i], maximum) }} /></div>
          <strong>{n} <small>vs {previous.frequency[i]}</small></strong>
        </div>)}
      </div>
      <p className="practice-takeaway">
        Clients with repeat visits accounted for <strong>{current.sessions - current.frequency[0]} of {current.sessions}</strong> sessions this period.
      </p>
    </section>
    <section className="practice-panel">
      <div className="practice-line">
        <h2><Clock3 size={19} /> Time between sessions</h2>
        <small>{gaps.median === null ? "No recorded gaps" : `Median ${plural(gaps.median, "day")}`}</small>
      </div>
      <div className="continuity-bars">
        {["0–7 days", "8–14 days", "15–21 days", "22–28 days", "29+ days"].map((label, i) => <div key={label}>
          <span>{label}</span>
          <div className="continuity-track"><i style={{ width: intervals ? percent(gaps.counts[i], intervals) : 0 }} /></div>
          <strong>{gaps.counts[i]} <small>{percent(gaps.counts[i], intervals)}</small></strong>
        </div>)}
      </div>
      <p className="practice-note">
        Counts gaps between consecutive completed sessions ending this period. The earlier session may fall in either period.
        One client can contribute several gaps.
      </p>
    </section>
  </div>;
}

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

export default function ContinuityPage() {
  const picker = useReportPeriod();
  const { start, end } = picker.period;
  const read = useCallback((body: unknown) => readContinuityReport(body, start, end), [start, end]);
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
  const { status, data, retry, explanation } = useZandaResource(
    appointmentsApiUrls.continuity(picker.period), read, false, import.meta.env.DEV ? beginTrace : undefined,
  );
  return <DashboardShell title="Client continuity" status={status} onRefresh={retry}>
    <div className="practice-report continuity">
      <Link to={`${privateRoutePaths.practice}?start=${start}&end=${end}`}><ArrowLeft size={15} /> Practice report</Link>
      <PeriodPicker title="Client continuity" {...picker} />
      {import.meta.env.DEV && trace && <Diagnostics key={trace.token} trace={trace} status={status} />}
      {data ? <>
        <Headline report={data} />
        <ClientMovement report={data} />
        <InitialAppointments report={data} />
        <FollowUpPanel report={data} key={`${start}-${end}`} />
        <Distributions report={data} />
      </> : <section className="practice-panel practice-status">
        {status === "loading" ? <><LoaderCircle size={20} /> Checking sessions and later bookings…</>
          : <><span>Couldn’t load client continuity. {explanation}</span>
            <button type="button" onClick={retry}>Try again</button></>}
      </section>}
    </div>
  </DashboardShell>;
}
