import { useState } from "react";
import { ArrowUpRight, CalendarClock, ChartNoAxesColumn, ChevronRight, Flag, Repeat2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { bandLabels } from "../../../shared/statistics";
import {
  recentCount, retentionTotals, secondVisitsByDay, trackedSessions, waitBands,
  type ContinuityReport, type RetentionWindow, type ReturnStep,
} from "../../../shared/zanda/continuity";
import { observationDays } from "../../../shared/zanda/continuityHistory";
import { followUpDays } from "../../../shared/zanda/currentContinuity";
import { initialFlag, reviewDaysAhead, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { cssPercent, formatDate, formatMonth, plural, shiftDateKey, shiftMonthKey } from "../../format";
import { clientsPath } from "../clients/rosterFilters";
import { reportSearch } from "./reportNavigation";
import { percent } from "./reportNumbers";

type Totals = ReturnType<typeof retentionTotals>;
const waitLabels = bandLabels(waitBands, 0);
const duration = (days: number | null) => days === null ? "—" : plural(days, "day");

function Headline({ data, totals }: { data: RetentionWindow; totals: Totals }) {
  const [observed, returned, , four] = totals.reached;
  const once = observed - returned;
  const { days, medianRepeatDays } = data;
  const checkpoints = secondVisitsByDay(data);
  const late = returned - checkpoints[0].count;
  return <>
    <div className="retention-headline">
      <div>
        <span>Returned for session two</span>
        <strong>{percent(returned, observed)}</strong>
        <small>{returned} of {observed} clients by day {days}</small>
      </div>
      <div>
        <span>Attended once</span>
        <strong>{once}</strong>
        <small>{percent(once, observed)} of clients</small>
      </div>
      <div>
        <span>Reached session four</span>
        <strong>{four}</strong>
        <small>{percent(four, observed)} of clients</small>
      </div>
      <div>
        <span>Typical span by day {days}</span>
        <strong>{duration(medianRepeatDays)}</strong>
        <small>Median first to last visit among returners</small>
      </div>
    </div>
    {checkpoints.length > 1 && <div className="retention-insight">
      <div>
        <h3><Repeat2 size={16} /> Second visits among the same {plural(observed, "client")}</h3>
        <small>{once + late === 0 ? "All had returned by day 28."
          : `Of the ${once + late} who hadn’t returned by day 28, ${late} came back by day ${days}.`}</small>
      </div>
      <div className="retention-checkpoints">
        {checkpoints.map(({ day, count }) => <div key={day}>
          <span>By day {day}</span>
          <span className="continuity-track"><i style={{ width: cssPercent(count, observed) }} /></span>
          <b>{count} · {percent(count, observed)}</b>
        </div>)}
      </div>
    </div>}
  </>;
}

function ReturnTiming({ step, session, returned, days }: {
  step: ReturnStep; session: number; returned: number; days: number;
}) {
  return <div className="retention-timing" aria-live="polite">
    <h3>Session {session} to {session + 1}</h3>
    {returned > 0 ? <>
      <div className="retention-wait"><strong>{duration(step.medianWait)}</strong> median wait</div>
      <small>Time between visits for {plural(returned, "client")} who came back by day {days}</small>
      <div className="retention-waits">
        {step.waits.map((count, index) => index && waitBands[index - 1] >= days ? null :
          <div key={index}>
            <span>{waitLabels[index]} days</span>
            <div className="continuity-track"><i style={{ width: cssPercent(count, returned) }} /></div>
            <b>{count}</b>
          </div>)}
      </div>
    </> : <p className="practice-note">Nobody reached session {session + 1} by day {days}.</p>}
    <p className="retention-missed">
      {step.interrupted
        ? <>After session {session}, {plural(step.interrupted, "client")} cancelled or missed a visit. <b>{step.resumed} returned by day {days}.</b></>
        : <>No cancellations or no-shows recorded before the next visit or day {days}.</>}
    </p>
  </div>;
}

function SessionPath({ data, reached }: { data: RetentionWindow; reached: number[] }) {
  const [selected, select] = useState(0);
  const index = reached[selected] ? selected : 0;
  const { steps, days } = data;
  return <section className="practice-panel">
    <div className="retention-path">
      <div>
        <h2><ChartNoAxesColumn size={19} />How far did clients get?</h2>
        <p className="practice-note">Select a session to see when clients came back. Each row uses the same {days} days from the initial session.</p>
        <div className="retention-row retention-labels">
          <span>Visit</span><span>Reached</span><span>Returned</span><span>Last visit</span>
        </div>
        {steps.map((_, i) => {
          const count = reached[i];
          const next = reached[i + 1];
          return <button type="button" className="retention-row" key={i} disabled={!count}
            aria-pressed={index === i} onClick={() => select(i)}
            aria-label={`Session ${i + 1}. ${count} reached it, ${next} continued and ${count - next} had no further visit by day ${days}.`}>
            <span>Visit {i + 1}</span>
            <span className="retention-reach">
              <span className="continuity-track"><i style={{ width: cssPercent(count, reached[0]) }} /></span>
              <b>{count}</b>
            </span>
            <span>{percent(next, count)}</span>
            <span>{count - next}</span>
            <ChevronRight size={15} />
          </button>;
        })}
        <div className="retention-row retention-last">
          <span>Visit {trackedSessions}+</span>
          <span className="retention-reach">
            <span className="continuity-track"><i style={{ width: cssPercent(reached.at(-1)!, reached[0]) }} /></span>
            <b>{reached.at(-1)}</b>
          </span>
        </div>
      </div>
      <ReturnTiming step={steps[index]} session={index + 1} returned={reached[index + 1]} days={days} />
    </div>
    <p className="practice-note">
      “Returned” is the share who reached the next visit. “Last visit” counts clients whose last visit by day {days} was this one.
      Later visits have less time left for a return. A gap alone can’t tell you whether care ended as planned.
    </p>
  </section>;
}

function RecentStarts({ days, recent, today }: { days: number; recent: Totals["recent"]; today: string }) {
  const { returned, booked, waiting, waitingSinceCutoff, unknown } = recent;
  const checked = booked + waiting > 0 || !unknown;
  return <section className="practice-panel retention-recent">
    <div className="practice-line">
      <h2><CalendarClock size={19} />Still within the first {days} days</h2>
      <Link to={clientsPath("second")}>Current second-visit follow-ups <ArrowUpRight size={15} /></Link>
    </div>
    <p className="practice-note">{plural(recentCount(recent), "recent start")} · Return rates exclude these clients until the full {days} days have passed.</p>
    <div className="retention-snapshot">
      <span><b>{returned}</b> Already returned</span>
      <span><b>{checked ? booked : "—"}</b> Second visit booked</span>
      <span><b>{checked ? waiting : "—"}</b><span>No second visit in diary
        {waiting > 0 && <small>{waitingSinceCutoff} started {followUpDays}+ days ago</small>}
      </span></span>
      {unknown > 0 && <span><b>{unknown}</b> Can’t confirm</span>}
    </div>
    <small>As of {formatDate(today, true)}. Bookings cover {reviewDaysAhead} days including today. These counts include all statuses.
      Clients checks the latest {reviewDaysAhead} days of attendance and leaves out On Hold and Closed profiles from follow-up.</small>
  </section>;
}

function MonthTable({ data }: { data: RetentionWindow }) {
  const milestones = [2, 3, 4, trackedSessions];
  return <section className="practice-panel retention-months">
    <h2><Flag size={18} />By month of first session</h2>
    <p className="practice-note">Read across to see how many reached each visit by day {data.days}. Rates use only clients with a full, confirmed {data.days} days.</p>
    <div className="practice-scroll">
      <table>
        <thead><tr>
          <th scope="col">Started</th><th scope="col">Starts</th><th scope="col">Full {data.days} days</th>
          <th scope="col">Once only</th>
          {milestones.map(n => <th key={n} scope="col">{n}+ visits</th>)}
        </tr></thead>
        <tbody>{[...data.months].reverse().map(({ month, reached, starts, recent, incomplete }) => {
          const [observed, returned] = reached;
          const early = recentCount(recent);
          return <tr key={month}>
            <th scope="row">{formatMonth(month)}</th>
            <td>{starts}</td>
            <td>{observed}
              {early > 0 && <small>{early} still early</small>}
              {incomplete > 0 && <small>{incomplete} unclear</small>}
            </td>
            {observed ? <>
              <td>{observed - returned}</td>
              {milestones.map(n => {
                const count = reached[n - 1];
                return <td key={n}>
                  <span style={{ backgroundColor: `rgb(98 92 243 / ${0.025 + 0.21 * count / observed})` }}>
                    <b>{percent(count, observed)}</b> <small>{count} of {observed}</small>
                  </span>
                </td>;
              })}
            </> : <td colSpan={milestones.length + 1}>{early
              ? `So far · ${recent.returned} returned · ${recent.booked} booked${recent.unknown ? ` · ${recent.unknown} unclear` : ""}`
              : starts ? "No confirmed results yet" : "No starts"}</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

/** Keep the selected number of months, ending with the last month whose final starter has had the full window. */
function EarlierStarts({ today, data }: { today: string; data: RetentionWindow }) {
  const [params] = useSearchParams();
  const firstTooRecent = shiftDateKey(today, -data.days);
  const end = shiftDateKey(`${firstTooRecent.slice(0, 7)}-01`, -1);
  const start = `${shiftMonthKey(end.slice(0, 7), 1 - data.months.length)}-01`;
  return <Link to={{ search: reportSearch(params, { from: start, to: end }) }}>
    See {plural(data.months.length, "full month")} ending {formatDate(end, true)} <ArrowUpRight size={15} />
  </Link>;
}

export function Retention({ report }: { report: ContinuityReport }) {
  const [params, setParams] = useSearchParams();
  const days = Number(params.get("days")) || observationDays;
  const data = report.windows.find(item => item.days === days) ?? report.windows[1];
  const totals = retentionTotals(data.months);
  const early = recentCount(totals.recent);
  const observed = totals.reached[0];
  const history = reportSearch(params, { view: "history" });
  const { unlinked, unresolvedStarts, diaryUnavailable, followUpUnavailable } = report;
  return <>
    <section className="practice-panel retention-summary">
      <div className="practice-line">
        <h2>After the first session</h2>
        <div className="practice-ranges" role="group" aria-label="Days to follow each client from their first session">
          {report.windows.map(item => <button type="button" key={item.days} aria-pressed={data.days === item.days}
            onClick={() => item.days !== data.days && setParams(reportSearch(params, { days: String(item.days) }))}>
            {item.days} days
          </button>)}
        </div>
      </div>
      {totals.starts ? <>
        <div className="practice-line retention-coverage">
          <small>
            {plural(totals.starts, "flagged start")} · {observed} with {data.days} complete days · {early} still early
            {totals.incomplete > 0 && ` · ${totals.incomplete} incomplete`}
          </small>
          {early > 0 && <EarlierStarts today={report.asOf} data={data} />}
        </div>
        {observed ? <Headline data={data} totals={totals} /> :
          <p className="practice-takeaway">No complete {data.days}-day results yet. Choose earlier start months to see return rates.</p>}
      </> : <p className="practice-takeaway">No completed sessions with the “{initialFlag}” flag and one linked profile in these months. Try earlier months.</p>}
      {(unlinked > 0 || unresolvedStarts > 0 || totals.incomplete > 0 || followUpUnavailable || diaryUnavailable) &&
        <p className="practice-caution">
          {followUpUnavailable && `Later attendance unavailable after ${formatDate(report.through, true)}. `}
          {diaryUnavailable && "The forward diary couldn’t be checked. "}
          {totals.incomplete > 0 && `Excluded ${plural(totals.incomplete, "start")} with missing or unconfirmed attendance. `}
          {unresolvedStarts > 0 && `${plural(unresolvedStarts, "flagged session")} awaiting an outcome. `}
          {unlinked > 0 && `${plural(unlinked, "completed session")} without a single linked profile. Returns may be understated.`}
        </p>}
    </section>
    {observed > 0 && <SessionPath key={report.start + report.end + data.days} data={data} reached={totals.reached} />}
    {early > 0 && <RecentStarts days={data.days} recent={totals.recent} today={report.asOf} />}
    {totals.starts > 0 && <MonthTable data={data} />}
    <div className="practice-panel retention-method">
      <div className="practice-line">
        <h2>How clients are counted</h2>
        <Link to={{ search: history }}>See {observationDays}-day fees per client in History <ArrowUpRight size={15} /></Link>
      </div>
      <p className="practice-note">
        Each profile starts once, at its first completed “{initialFlag}” in these months. A shared couples profile counts as one.
        Visits are completed client sessions of at least {reviewMinimumMinutes} minutes. We follow each client through day {data.days},
        even when that falls after the selected months. A cancellation or no-show counts once per client between visits, excluding reschedules.
      </p>
    </div>
  </>;
}
