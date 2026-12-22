import { useRef } from "react";
import {
  ArrowUpRight, CalendarCheck2, CircleDollarSign, Flag,
  Hourglass, Milestone, Repeat2, Table2, UsersRound,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  caseloadMovement, milestoneWindowDays, observationDays, visitBands,
  type ContinuityHistory, type HistoryFigures, type HistoryMonth, type Lifespan,
} from "../../../shared/zanda/continuityHistory";
import { initialFlag, reviewDaysAhead, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { cssPercent, formatDate, formatMonth, formatShortMonth, plural, shiftDateKey, shiftMonthKey } from "../../format";
import { reportSearch } from "./reportNavigation";
import { money, percent, sessionBandLabels, signed } from "./reportNumbers";
import "./continuityHistory.css";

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
  average: { icon: CircleDollarSign, label: "Fees per client" },
};
type Measure = keyof typeof measures;
const measureKeys = Object.keys(measures) as Measure[];

function Caseload({ report }: HistoryProps) {
  const { months, totals } = report;
  const latest = months.at(-1)!;
  const [params, setParams] = useSearchParams();
  const chart = useRef<HTMLDivElement>(null);
  const measure = measureKeys.find(key => key === params.get("metric")) ?? "active";
  const focus = months.find(row => row.month === params.get("month")) ?? latest;
  const selectMonth = (month: string) => setParams(reportSearch(params, { month }), { replace: true });
  const values = months.map(row => measure === "average" ? average(row.invoiced, row.clients) : row[measure]);
  const min = Math.min(0, ...values.map(n => n ?? 0));
  const max = Math.max(0, ...values.map(n => n ?? 0));
  const span = max - min || 1;
  const format = (value: number | null) => measure === "average" ? amount(value) : String(value);
  const headline: Record<Measure, [value: string | number, detail: string]> = {
    active: [latest.active, `${signed(latest.active - months[0].opening)} since ${formatDate(report.start, true)}`],
    initial: [totals.initial, "Distinct flagged profiles"],
    sessions: [totals.sessions, `${plural(totals.clients, "client")} seen`],
    average: [amount(average(totals.invoiced, totals.clients)), totals.invoiced === null
      ? "Invoice check incomplete" : `${amount(totals.invoiced)} invoiced in total`],
  };
  return <>
    <section className="practice-panel practice-trend">
      <div className="practice-measures">
        {measureKeys.map(key => {
          const { icon: Icon, label } = measures[key];
          return <button key={key} type="button" aria-pressed={key === measure}
            onClick={() => setParams(reportSearch(params, { metric: key }), { replace: true })}>
            <span><Icon size={17} />{label}</span>
            <strong>{headline[key][0]}</strong><small>{headline[key][1]}</small>
          </button>;
        })}
      </div>
      <div className="practice-timeline" ref={chart}>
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
                title={`${formatMonth(row.month)} · ${format(value)}`}
                onClick={() => selectMonth(row.month)}>
                {value === null ? <em>—</em> : <i style={{
                  height: `${Math.abs(value) * 100 / span}%`,
                  bottom: `${(Math.min(0, value) - min) * 100 / span}%`,
                }} />}
                <span>{formatShortMonth(row.month)}</span>
              </button>;
            })}
          </div>
        </div>
        <MonthlyMovement month={focus} end={report.end} />
      </div>
    </section>
    <MonthlyBreakdown report={report} focus={focus} onSelect={month => {
      selectMonth(month);
      chart.current?.scrollIntoView({ block: "nearest" });
    }} />
  </>;
}

function MonthlyMovement({ month, end }: { month: HistoryMonth; end: string }) {
  const [params] = useSearchParams();
  const { opening, active, inactive, returning } = month;
  const { joined, flagged, net } = caseloadMovement(month);
  const from = `${month.month}-01`;
  const last = month.month === end.slice(0, 7) ? end : shiftDateKey(`${shiftMonthKey(month.month, 1)}-01`, -1);
  const summary = reportSearch(params, { view: "summary", start: from, end: last });
  const retention = reportSearch(params, { view: "retention", from, to: last });
  return <div className="history-movement">
    <div className="practice-line">
      <h3>{formatMonth(month.month)} · Active clients</h3>
      <div className="report-links">
        <Link to={{ search: summary }}>Session summary <ArrowUpRight size={14} /></Link>
        <Link to={{ search: retention }}>Retention for {plural(month.initial, "start")} <ArrowUpRight size={14} /></Link>
      </div>
    </div>
    <dl>
      <div><dt>Opening</dt><dd>{opening}</dd></div>
      <div><dt>Became active</dt><dd>{signed(joined)}</dd></div>
      <div><dt>Became inactive</dt><dd>{signed(-inactive)}</dd></div>
      <div><dt>At {formatDate(last, true)}</dt><dd>{active}</dd></div>
      <div><dt>Net change</dt><dd>{signed(net)}</dd></div>
    </dl>
    <small>
      {joined ? <>{plural(joined, "client")} became active. {flagged} had an initial flag and {returning} had none.</>
        : "No clients became active this month."}{" "}
      {month.initial > flagged && <>{plural(month.initial - flagged, "already active client")} had an initial flag. </>}
      Select another month on the chart or in the table.
    </small>
  </div>;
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
          <th scope="col">Month</th><th scope="col">Active</th><th scope="col">Net</th><th scope="col">Seen</th><th scope="col">Initial</th>
          <th scope="col">Back after gap</th><th scope="col">Became inactive</th><th scope="col">Sessions</th>
          <th scope="col">Invoiced</th><th scope="col">Per client</th>
        </tr></thead>
        <tbody>{months.map(row => <tr key={row.month} data-selected={row === focus}>
          <th scope="row"><button type="button" onClick={() => onSelect(row.month)} aria-pressed={row === focus}>
            {formatShortMonth(row.month)} {row.month.slice(0, 4)}
          </button></th>
          <td>{row.active}</td><td>{signed(caseloadMovement(row).net)}</td><td>{row.clients}</td><td>{row.initial}</td><td>{row.returning}</td>
          <td>{row.inactive}</td><td>{row.sessions}</td><td>{amount(row.invoiced)}</td>
          <td>{amount(average(row.invoiced, row.clients))}</td>
        </tr>)}</tbody>
        <tfoot><tr>
          <th scope="row">Whole range</th><td>{months.at(-1)!.active}</td><td>{signed(months.at(-1)!.active - months[0].opening)}</td>
          <td>{totals.clients}</td><td>{totals.initial}</td>
          <td>—</td><td>—</td><td>{totals.sessions}</td><td>{amount(totals.invoiced)}</td>
          <td>{amount(average(totals.invoiced, totals.clients))}</td>
        </tr></tfoot>
      </table>
    </div>
    <p className="practice-note">
      <b>Active</b> means seen in the {reviewDaysAhead} days up to the end of each month or the last date shown.
      {" "}<b>Net</b> shows the change since the start. <b>Back after gap</b> counts clients who were inactive at the start of the month and returned without an initial flag.
      {" "}<b>Became inactive</b> counts those active at the start who fell outside that window.
    </p>
    <p className="practice-note">
      For fees per client we divide invoiced fees on completed sessions of {reviewMinimumMinutes}+ minutes by the clients seen.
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
          <span>Days {days - milestoneWindowDays + 1}–{days}</span>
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
  const [params] = useSearchParams();
  const retention = reportSearch(params, { view: "retention", days: String(observationDays) });
  const { totals, lifespan, through, followUpUnavailable } = report;
  const { observed, recent, incomplete, frequency, medianDays, medianRepeatDays, toDate } = lifespan;
  if (!totals.initial) return <section className="practice-panel">
    <h2><Hourglass size={19} /> After an initial session</h2>
    <p className="practice-note">No completed sessions carried the {initialFlag} flag in these months.</p>
  </section>;
  return <>
    <section className="practice-panel history-lifespan">
      <div className="practice-line">
        <h2><Hourglass size={19} /> After an initial session</h2>
        <Link to={{ search: retention }}>See the {observationDays}-day return path <ArrowUpRight size={15} /></Link>
      </div>
      <p className="practice-note">
        Follow-up covers each first completed <b>{initialFlag}</b> in these months through {formatDate(through, true)}, up to a year per client.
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
