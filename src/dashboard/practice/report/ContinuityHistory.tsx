import { useState } from "react";
import {
  CalendarCheck2, CalendarRange, ChevronLeft, ChevronRight, CircleDollarSign, Flag,
  Hourglass, Milestone, Repeat2, Table2, UsersRound,
} from "lucide-react";
import { isDateKey } from "../../../shared/dates";
import { historyPeriod } from "../../../shared/zanda/api";
import {
  historyMonths, maxHistoryMonths, milestoneWindowDays, observationDays, visitBands,
  type ContinuityHistory, type HistoryFigures, type HistoryMonth, type HistoryPeriod, type Lifespan,
} from "../../../shared/zanda/continuityHistory";
import { initialFlag, reviewDaysAhead, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { cssPercent, formatDate, formatMonth, formatShortMonth, plural, shiftDateKey, shiftMonthKey } from "../../format";
import { money, percent, sessionBandLabels } from "./reportNumbers";
import "./continuityHistory.css";

const presetMonths: readonly number[] = [3, 6, maxHistoryMonths];

type PeriodProps = { period: HistoryPeriod; today: string; starts: boolean; onChange: (range: HistoryPeriod) => void };

export function HistoryPicker({ period, today, starts, onChange }: PeriodProps) {
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const yesterday = shiftDateKey(today, -1);
  const latestMonth = yesterday.slice(0, 7);
  const firstMonth = period.start.slice(0, 7);
  const lastMonth = period.end.slice(0, 7);
  const length = historyMonths(period).length;
  function apply(from: string, to: string) {
    const valid = isDateKey(`${from}-01`) && isDateKey(`${to}-01`) && to <= latestMonth;
    const range = valid && historyPeriod(`${from}-01`,
      to === latestMonth ? yesterday : shiftDateKey(`${shiftMonthKey(to, 1)}-01`, -1), today);
    if (!range) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    setInvalid(false);
    onChange(range);
  }
  const showMonthsEnding = (end: string, count: number) => apply(shiftMonthKey(end, 1 - count), end);
  const laterEnd = shiftMonthKey(lastMonth, length);
  return <header className="practice-heading history-picker">
    <div className="practice-dates">
      {starts && <span>Clients who started</span>}
      <button type="button" aria-label="Earlier months" onClick={() => showMonthsEnding(shiftMonthKey(firstMonth, -1), length)}>
        <ChevronLeft size={17} /></button>
      <strong>{formatDate(period.start, true)} – {formatDate(period.end, true)}</strong>
      <button type="button" disabled={lastMonth === latestMonth} aria-label="Later months"
        onClick={() => showMonthsEnding(laterEnd > latestMonth ? latestMonth : laterEnd, length)}><ChevronRight size={17} /></button>
    </div>
    <div className="practice-ranges">
      {presetMonths.map(count => <button type="button" key={count}
        aria-pressed={!editing && length === count && lastMonth === latestMonth}
        onClick={() => showMonthsEnding(latestMonth, count)}>{count} months</button>)}
      <button type="button" aria-expanded={editing}
        aria-pressed={editing || lastMonth !== latestMonth || !presetMonths.includes(length)}
        onClick={() => { setEditing(!editing); setInvalid(false); }}><CalendarRange size={16} />Choose months</button>
    </div>
    {editing && <form key={firstMonth + lastMonth} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      apply(String(data.get("from")), String(data.get("to")));
    }}>
      <label>From <input type="month" required name="from" max={latestMonth} defaultValue={firstMonth} placeholder="YYYY-MM" /></label>
      <label>To <input type="month" required name="to" max={latestMonth} defaultValue={lastMonth} placeholder="YYYY-MM" /></label>
      <button type="submit">Apply</button>
      <span role="status">
        {invalid && "Check the dates. "}Select up to {maxHistoryMonths} months. The current month runs through yesterday.
      </span>
    </form>}
  </header>;
}

type HistoryProps = { report: ContinuityHistory };
const amount = (cents: number | null) => cents === null ? "—" : money(cents);
const average = (cents: number | null, count: number) => cents === null || !count ? null : Math.round(cents / count);
const duration = (days: number | null) => days === null ? "—" : plural(days, "day");

function IncomeNote({ figures }: { figures: Pick<HistoryFigures, "withoutInvoice" | "unchecked"> }) {
  const { withoutInvoice, unchecked } = figures;
  if (!withoutInvoice && !unchecked) return null;
  return <p className="practice-caution">
    {unchecked > 0 && <>Couldn’t verify invoices for {plural(unchecked, "session")}. Affected amounts are hidden. </>}
    {withoutInvoice > 0 && <>{plural(withoutInvoice, "session")} with no active invoice included at $0.</>}
  </p>;
}

const measures = {
  active: { icon: UsersRound, label: "Active clients" },
  initial: { icon: Flag, label: "Initial clients" },
  sessions: { icon: CalendarCheck2, label: "Sessions" },
  average: { icon: CircleDollarSign, label: "Income per client" },
};
type Measure = keyof typeof measures;

function Caseload({ report }: HistoryProps) {
  const { months, totals } = report;
  const latest = months.at(-1)!;
  const [measure, setMeasure] = useState<Measure>("active");
  const [selected, setSelected] = useState(latest.month);
  const focus = months.find(row => row.month === selected) ?? latest;
  const values = months.map(row => measure === "average" ? average(row.invoiced, row.clients) : row[measure]);
  const min = Math.min(0, ...values.map(n => n ?? 0));
  const max = Math.max(0, ...values.map(n => n ?? 0));
  const span = max - min || 1;
  const format = (value: number | null) => measure === "average" ? amount(value) : String(value);
  const headline: Record<Measure, [value: string | number, detail: string]> = {
    active: [latest.active, `On ${formatDate(report.end, true)}`],
    initial: [totals.initial, "Flagged in these months"],
    sessions: [totals.sessions, `${plural(totals.clients, "client")} seen`],
    average: [amount(average(totals.invoiced, totals.clients)), totals.invoiced === null
      ? "Invoice check incomplete" : `${amount(totals.invoiced)} invoiced in total`],
  };
  return <>
    <section className="practice-panel practice-trend">
      <div className="practice-measures">
        {(Object.keys(measures) as Measure[]).map(key => {
          const { icon: Icon, label } = measures[key];
          return <button key={key} type="button" aria-pressed={key === measure} onClick={() => setMeasure(key)}>
            <span><Icon size={17} />{label}</span>
            <strong>{headline[key][0]}</strong><small>{headline[key][1]}</small>
          </button>;
        })}
      </div>
      <div className="practice-timeline">
        <div className="practice-line">
          <h2>Caseload over time</h2>
          <span className="history-point">{formatMonth(focus.month)} · {measures[measure].label}
            <b>{format(values[months.indexOf(focus)])}</b>
          </span>
        </div>
        <div className="history-plot" data-measure={measure}>
          <div className="history-axis"><span>{max !== min && format(max)}</span><span>{format(min)}</span></div>
          <div className="history-series">
            <i className="practice-baseline" style={{ bottom: `${-100 * min / span}%` }} />
            {months.map((row, i) => {
              const value = values[i];
              return <button type="button" key={row.month} aria-pressed={focus === row}
                aria-label={`${formatMonth(row.month)} · ${format(value)}`}
                onMouseEnter={() => setSelected(row.month)} onFocus={() => setSelected(row.month)}
                onClick={() => setSelected(row.month)}>
                {value === null ? <em>—</em> : <i style={{
                  height: `${Math.abs(value) * 100 / span}%`,
                  bottom: `${(Math.min(0, value) - min) * 100 / span}%`,
                }} />}
                <span>{formatShortMonth(row.month)}</span>
              </button>;
            })}
          </div>
        </div>
        <div className="history-caption">
          <b>{formatMonth(focus.month)}</b>
          <span>{focus.clients} seen</span><span>{focus.initial} initial</span>
          <span>{focus.returning} back after a gap</span><span>{focus.inactive} became inactive</span>
          <span>{focus.sessions} sessions</span><span>{amount(focus.invoiced)} invoiced</span>
        </div>
      </div>
    </section>
    <MonthlyBreakdown report={report} focus={focus} onSelect={setSelected} />
  </>;
}

function MonthlyBreakdown({ report, focus, onSelect }: HistoryProps & {
  focus: HistoryMonth;
  onSelect: (month: string) => void;
}) {
  const { months, totals } = report;
  return <section className="practice-panel practice-mix history-months">
    <div className="practice-line">
      <h2><Table2 size={19} /> Monthly breakdown</h2>
      <small>Fees invoiced · by session date</small>
    </div>
    <div className="practice-scroll">
      <table>
        <thead><tr>
          <th scope="col">Month</th><th scope="col">Active</th><th scope="col">Seen</th><th scope="col">Initial</th>
          <th scope="col">Back after a gap</th><th scope="col">Became inactive</th><th scope="col">Sessions</th>
          <th scope="col">Invoiced</th><th scope="col">Per client</th>
        </tr></thead>
        <tbody>{months.map(row => <tr key={row.month} data-selected={row === focus}>
          <th scope="row"><button type="button" onClick={() => onSelect(row.month)} aria-pressed={row === focus}>
            {formatShortMonth(row.month)} {row.month.slice(0, 4)}
          </button></th>
          <td>{row.active}</td><td>{row.clients}</td><td>{row.initial}</td><td>{row.returning}</td>
          <td>{row.inactive}</td><td>{row.sessions}</td><td>{amount(row.invoiced)}</td>
          <td>{amount(average(row.invoiced, row.clients))}</td>
        </tr>)}</tbody>
        <tfoot><tr>
          <th scope="row">Whole range</th><td>—</td><td>{totals.clients}</td><td>{totals.initial}</td>
          <td>—</td><td>—</td><td>{totals.sessions}</td><td>{amount(totals.invoiced)}</td>
          <td>{amount(average(totals.invoiced, totals.clients))}</td>
        </tr></tfoot>
      </table>
    </div>
    <p className="practice-note">
      <b>Active</b> means seen in the {reviewDaysAhead} days up to the end of each month or the last date shown.
      {" "}<b>Back after a gap</b> counts clients who were inactive at the start of the month and returned without an initial flag.
      {" "}<b>Became inactive</b> counts those active at the start who fell outside that window.
    </p>
    <p className="practice-note">
      Income per client divides fees invoiced for completed sessions of {reviewMinimumMinutes}+ minutes by the clients seen.
      Each profile counts once across the whole range, including shared couples profiles.
    </p>
    <IncomeNote figures={totals} />
  </section>;
}

const visitLabels = sessionBandLabels(visitBands);

function LifespanBars({ figures }: { figures: Lifespan }) {
  const { frequency, milestones, observed } = figures;
  return <div className="practice-pair history-distributions">
    <section className="practice-panel">
      <h2><Repeat2 size={19} /> Visits in the first {observationDays} days</h2>
      <div className="continuity-bars">
        {visitLabels.map((label, i) => <div key={label}>
          <span>{label}</span>
          <div className="continuity-track"><i style={{ width: cssPercent(frequency[i], observed) }} /></div>
          <strong>{observed ? frequency[i] : "—"} <small>{observed > 0 && percent(frequency[i], observed)}</small></strong>
        </div>)}
      </div>
      <p className="practice-note">Includes the initial appointment. Only clients with {observationDays} complete days of follow-up count here.</p>
    </section>
    <section className="practice-panel">
      <h2><Milestone size={19} /> Attendance after starting</h2>
      <div className="continuity-bars">
        {milestones.map(({ days, attended, eligible }) => <div key={days}>
          <span>Month {Math.round(days / 30)}</span>
          <div className="continuity-track"><i style={{ width: cssPercent(attended, eligible) }} /></div>
          <strong>{eligible ? <>{percent(attended, eligible)} <small>{attended}/{eligible}</small></> : "—"}</strong>
        </div>)}
      </div>
      <p className="practice-note">
        Each row counts clients seen in the {milestoneWindowDays} days ending at that milestone. Only complete windows count.
        Clients can return after a break, so the share can rise again.
      </p>
    </section>
  </div>;
}

function ClientLifespan({ report }: HistoryProps) {
  const { totals, lifespan, through, followUpUnavailable } = report;
  const { observed, recent, incomplete, frequency, medianDays, medianRepeatDays, toDate } = lifespan;
  if (!totals.initial) return <section className="practice-panel">
    <h2><Hourglass size={19} /> Client lifespan</h2>
    <p className="practice-note">No completed sessions carried the {initialFlag} flag in these months.</p>
  </section>;
  return <>
    <section className="practice-panel history-lifespan">
      <div className="practice-line">
        <h2><Hourglass size={19} /> Client lifespan</h2>
        <small>{plural(totals.initial, "initial client")} · follow-up through {formatDate(through, true)}</small>
      </div>
      <p className="practice-note">
        We follow each client from their first completed session marked <b>{initialFlag}</b> in these months.
        {" "}{observed} of {totals.initial} had a full {observationDays} days of recorded follow-up.
        {recent > 0 && ` ${recent} started more recently.`}
        {incomplete > 0 && ` Records were incomplete for ${plural(incomplete, "client")}.`}
      </p>
      {followUpUnavailable && <p className="practice-caution">Later appointments were unavailable. Follow-up stops at the selected end date.</p>}
      {observed > 0 && <div className="continuity-metrics">
        <div><span>Only attended once</span><strong>{frequency[0]}</strong>
          <small>{percent(frequency[0], observed)} of {observed} clients</small></div>
        <div><span>Typical engagement</span><strong>{duration(medianDays)}</strong>
          <small>Median from first to last visit</small></div>
        <div><span>Among repeat clients</span><strong>{duration(medianRepeatDays)}</strong>
          <small>Median across {plural(observed - frequency[0], "client")}</small></div>
        <div><span>Per initial client</span><strong>{amount(average(lifespan.invoiced, observed))}</strong>
          <small>{lifespan.invoiced === null ? "Invoice check incomplete"
            : `${amount(lifespan.invoiced)} invoiced over ${observationDays} days`}</small></div>
      </div>}
      <IncomeNote figures={lifespan} />
      {toDate.clients > 0 && <p className="practice-takeaway">
        <b>Over up to one year</b>, {toDate.once} of {toDate.clients} clients attended once.
        {" "}Median time from first to last visit was <b>{duration(toDate.medianDays)}</b>
        {toDate.medianRepeatDays !== null && <>, or <b>{duration(toDate.medianRepeatDays)}</b> among those who returned</>}.
        {" "}These figures include recent starts and can change as clients return.
      </p>}
    </section>
    <LifespanBars figures={lifespan} />
  </>;
}

export function ContinuityHistoryView({ report }: { report: ContinuityHistory }) {
  return <>
    {(report.unlinked > 0 || report.unresolved > 0) && <p className="practice-caution">
      Excluded {[
        report.unlinked > 0 && `${plural(report.unlinked, "session")} without a unique profile`,
        report.unresolved > 0 && `${plural(report.unresolved, "appointment")} with no recorded outcome`,
      ].filter(Boolean).join(" and ")}.
    </p>}
    <Caseload report={report} />
    <ClientLifespan report={report} />
  </>;
}
