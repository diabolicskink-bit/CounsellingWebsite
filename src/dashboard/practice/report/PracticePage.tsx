import { useCallback, useState } from "react";
import { ArrowUpRight, CalendarRange, ChevronLeft, ChevronRight, Globe2, LoaderCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { privateRoutePaths } from "../../../app/routes";
import { getPerthDateKey } from "../../../shared/dates";
import { maxPracticeDays, practicePeriod, type PracticePeriod } from "../../../shared/practicePeriod";
import type { PracticeAnalyticsReport, WebsiteActivityTotals } from "../../../shared/reporting/reports";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { readPracticeReport } from "../../../shared/zanda/practiceReport";
import useAnalyticsReport from "../../analytics/reports/useAnalyticsReport";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, plural, shiftDateKey, shiftMonthKey } from "../../format";
import useNow from "../../useNow";
import useZandaResource from "../useZandaResource";
import { Attendance, Continuity, SessionMix } from "./PracticeDetails";
import { Change, PracticeTrend } from "./PracticeTrend";
import "./practice.css";

function PeriodPicker({ period, today, onChange }: {
  period: PracticePeriod; today: string; onChange: (start: string, end: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { start, end, days, previousStart, previousEnd } = period;
  const yesterday = shiftDateKey(today, -1);
  const month = today.slice(0, 7);
  const options = [
    { label: "7 days", start: shiftDateKey(today, -7), end: yesterday },
    { label: "28 days", start: shiftDateKey(today, -28), end: yesterday },
    { label: "12 weeks", start: shiftDateKey(today, -84), end: yesterday },
    { label: "Last month", start: `${shiftMonthKey(month, -1)}-01`, end: shiftDateKey(`${month}-01`, -1) },
  ];
  const selected = options.find(option => start === option.start && end === option.end);
  function apply(first: string, last: string) {
    if (!practicePeriod(first, last, today)) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    onChange(first, last);
  }
  return (
    <header className="practice-heading">
      <h1>Practice report</h1>
      <div className="practice-ranges">
        {options.map(option => <button key={option.label} type="button" aria-pressed={option === selected && !editing}
          onClick={() => apply(option.start, option.end)}>{option.label}</button>)}
        <button type="button" aria-pressed={!selected || editing} aria-expanded={editing}
          onClick={() => { setEditing(!editing); setInvalid(false); }}><CalendarRange size={15} /> Custom</button>
      </div>
      <div className="practice-dates">
        <button type="button" aria-label="Previous period" onClick={() => apply(previousStart, previousEnd)}><ChevronLeft size={17} /></button>
        <strong>{formatDate(start, true)}{start !== end && ` – ${formatDate(end, true)}`}</strong>
        <button type="button" aria-label="Next period" disabled={shiftDateKey(end, days) >= today}
          onClick={() => apply(shiftDateKey(start, days), shiftDateKey(end, days))}><ChevronRight size={17} /></button>
        <span>Compared with {formatDate(previousStart, true)}{previousStart !== previousEnd && ` – ${formatDate(previousEnd, true)}`}</span>
      </div>
      {editing && <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        apply(String(data.get("start")), String(data.get("end")));
      }}>
        <label>From <input type="date" name="start" required defaultValue={start} max={yesterday} /></label>
        <label>To <input type="date" name="end" required defaultValue={end} max={yesterday} /></label>
        <button type="submit">Apply dates</button>
        <span role="status">{invalid ? "Check the date order and range. " : ""}Choose up to {maxPracticeDays} complete days.</span>
      </form>}
    </header>
  );
}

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

export default function PracticePage() {
  const [params, setParams] = useSearchParams();
  const today = getPerthDateKey(new Date(useNow()));
  const period = practicePeriod(params.get("start"), params.get("end"), today)
    ?? practicePeriod(shiftDateKey(today, -28), shiftDateKey(today, -1), today)!;
  const { start, end } = period;
  const readReport = useCallback((body: unknown) => readPracticeReport(body, start, end), [start, end]);
  const practice = useZandaResource(appointmentsApiUrls.practice(period), readReport);
  const dates = `start=${start}&end=${end}`;
  const website = useAnalyticsReport(`/api/analytics?report=practice&${dates}`, "practice");
  const loading = practice.status === "loading" || website.status === "loading";
  const cutoff = shiftDateKey(today, -364);
  const report = practice.data;
  return (
    <DashboardShell title="Practice report" status={loading ? "loading" : "ready"}
      onRefresh={() => { practice.retry(); website.retry(); }}>
      <div className="practice-report">
        <PeriodPicker key={dates} period={period} today={today}
          onChange={(start, end) => setParams({ start, end })} />
        {report ? <>
          <PracticeTrend key={dates} report={report} period={period} />
          <SessionMix report={report} />
          <div className="practice-pair">
            <Continuity report={report} />
            <Attendance report={report} />
          </div>
        </> : <section className="practice-panel practice-status">
          {practice.status === "loading"
            ? <><LoaderCircle size={20} /> Checking appointments, invoices and payments…</>
            : <><span>Couldn’t load the practice report. {practice.explanation}</span>
              <button type="button" onClick={practice.retry}>Try again</button></>}
        </section>}
        <section className="practice-panel practice-website">
          <div className="practice-line">
            <h2><Globe2 size={19} /> Website enquiries</h2>
            <Link to={`${privateRoutePaths.analyticsReferrers}?${dates}`}>Traffic sources <ArrowUpRight size={15} /></Link>
          </div>
          {start < cutoff ? <p className="practice-note">This period extends beyond the 12 months of retained website data.</p>
            : website.report?.startDate === start && website.report.endDate === end
              ? <WebsiteNumbers report={website.report} compare={period.previousStart >= cutoff} />
              : <div className="practice-status">{website.status === "loading" ? "Loading website activity…" : <>
                <span>Website activity unavailable.</span><button type="button" onClick={website.retry}>Try again</button>
              </>}</div>}
        </section>
      </div>
    </DashboardShell>
  );
}
