import { useState } from "react";
import { ArrowUpRight, CalendarDays, ListChecks, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import {
  followUpDays, readyForFollowUp, type ContinuityReview, type CurrentContinuity,
} from "../../../shared/zanda/currentContinuity";
import { initialFlag, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { formatDate, parseDateKey, plural } from "../../format";
import { clientPath } from "../appointmentFormat";
import { FollowUpStatus, type StatusTarget } from "./FollowUpStatus";
import "./currentContinuity.css";

type CurrentProps = { report: CurrentContinuity };
type ReviewProps = CurrentProps & { onCheckRemaining: () => void };

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
function day(date: string) {
  return shortDate.format(parseDateKey(date));
}

function CaseloadHealth({ report }: CurrentProps) {
  const { active, oneBooking, multipleBookings, unbooked, initial, initialOnly, initialBooked } = report;
  const booked = oneBooking + multipleBookings;
  const share = (count: number) => active ? 100 * count / active : 0;
  const ring = `conic-gradient(var(--report-purple) ${share(oneBooking)}%,
    var(--mint) 0 ${share(booked)}%, var(--report-line) 0)`;
  return <section className="practice-panel current-health">
    <div className="practice-line">
      <h2><UsersRound size={19} /> Caseload health</h2>
      <small>{day(report.since)} – {formatDate(report.today, true)}</small>
    </div>
    <div className="current-coverage">
      <div className="current-ring" style={{ background: ring }}>
        <strong>{active ? `${Math.round(share(booked))}%` : "—"}</strong>
        <small>Booked ahead</small>
      </div>
      <div>
        <strong>{active ? `${booked} of ${plural(active, "active client")}` : "No active clients"}</strong>
        <dl>
          <div><dt>One booking</dt><dd>{oneBooking}</dd></div>
          <div><dt>Two or more</dt><dd>{multipleBookings}</dd></div>
          <div><dt>No booking</dt><dd>{unbooked}</dd></div>
        </dl>
      </div>
    </div>
    <div className="current-initials">
      <strong>{plural(initial, "initial client")}</strong>
      {initial > 0 && <span>
        {initial - initialOnly} returned · {initialBooked} booked for session two · {initialOnly - initialBooked} unbooked
      </span>}
    </div>
    <p className="practice-note">
      Active clients attended a session of {reviewMinimumMinutes}+ minutes in the last six weeks.
      A shared profile counts once.
    </p>
  </section>;
}

function ForwardDiary({ report: { today, until, weeks } }: CurrentProps) {
  const [selected, setSelected] = useState(0);
  const week = weeks[selected];
  const totals = weeks.map(row => row.initial + row.other);
  const sessions = totals.reduce((sum, n) => sum + n, 0);
  const initial = weeks.reduce((sum, row) => sum + row.initial, 0);
  const maximum = Math.max(1, ...totals);

  return <section className="practice-panel current-diary">
    <div className="practice-line">
      <h2><CalendarDays size={19} /> Forward diary</h2>
      <small>{day(today)} – {formatDate(until, true)}</small>
    </div>
    <div className="practice-line diary-totals">
      <strong>{plural(sessions, "session")}</strong>
      <div className="practice-legend">
        <span>{initial} initial</span><span>{sessions - initial} other</span>
      </div>
    </div>
    {sessions ? <>
      <div className="diary-weeks">
        {weeks.map((row, i) => (
          <button key={row.start} type="button" aria-pressed={i === selected}
            aria-label={`${day(row.start)} – ${day(row.end)} · ${row.initial} initial · ${row.other} other`}
            onFocus={() => setSelected(i)} onMouseEnter={() => setSelected(i)} onClick={() => setSelected(i)}>
            <span>
              <b>{totals[i]}</b>
              {row.initial > 0 && <i style={{ height: `${100 * row.initial / maximum}%` }} />}
              <i style={{ height: `${100 * row.other / maximum}%` }} />
            </span>
            <small>{day(row.start)}</small>
          </button>
        ))}
      </div>
      <div className="diary-detail">
        <strong>{day(week.start)} – {day(week.end)}</strong>
        <span>{plural(week.clients, "client")} · {week.initial} initial · {week.other} other</span>
      </div>
    </> : <div className="diary-empty">No sessions booked in the next six weeks.</div>}
    <p className="practice-note">
      Both panels count bookings of {reviewMinimumMinutes}+ minutes over the next six weeks, including sessions
      underway today. The <b>{initialFlag}</b> flag identifies initial sessions.
    </p>
  </section>;
}

const filters = [
  ["all", "All"], ["followUp", `Follow up · ${followUpDays}+ days`], ["recent", `Under ${followUpDays} days`],
  ["initial", "Initial"], ["cancelled", "Cancelled"], ["missed", "No-shows"],
] as const;

const reasonLabels: Record<ContinuityReview["reason"], string> = {
  initial: "No second booking", unbooked: "No next booking", cancelled: "Cancelled", missed: "No-show",
};

type RowProps = { row: ContinuityReview; today: string; onChange: (target: StatusTarget) => void };

function ReviewRow({ row, today, onChange }: RowProps) {
  const { reason, name, appointmentId, statusCheck, lastCompleted, daysSince, usualGap } = row;
  const client = name ?? "Name unavailable";
  const priority = readyForFollowUp(row, today);
  return <tr data-priority={priority}>
    <th scope="row">{appointmentId
      ? <Link to={clientPath(appointmentId)}>{client} <ArrowUpRight size={14} /></Link>
      : client}</th>
    <td><span className="current-reason" data-reason={reason}>{reasonLabels[reason]}</span>
      {row.awaitingSecond && reason !== "initial" && <small>Awaiting second visit</small>}
    </td>
    <td>
      <span>Last appointment </span>{daysSince === 0 ? "Today" : `${plural(daysSince, "day")} ago`}
      {lastCompleted !== row.date && <small>{day(row.date)}</small>}
    </td>
    <td><span>Last seen </span>{lastCompleted ? formatDate(lastCompleted, true) : "—"}</td>
    <td><span>Usual gap </span>{usualGap === null ? "—" : plural(usualGap, "day")}</td>
    <td className="review-action">{appointmentId && name && statusCheck
      ? <button type="button" aria-haspopup="dialog" aria-label={`Set status for ${name} in Zanda`}
          onClick={() => onChange({ appointmentId, statusCheck, name, date: row.date })}>Set status</button>
      : <small>Status change unavailable</small>}</td>
  </tr>;
}

function WorthReviewing({ report, onCheckRemaining }: ReviewProps) {
  const { until, historyAvailable, unlinked, unresolved, unchecked } = report;
  const [review, setReview] = useState(report.review);
  const [target, setTarget] = useState<StatusTarget>();
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<typeof filters[number][0]>("all");
  function matching(key: typeof filter) {
    if (key === "all") return review;
    if (key === "initial") return review.filter(row => row.awaitingSecond);
    if (key === "followUp" || key === "recent") {
      return review.filter(row => readyForFollowUp(row, report.today) === (key === "followUp"));
    }
    return review.filter(row => row.reason === key);
  }
  const activeFilter = matching(filter).length ? filter : "all";
  const selected = matching(activeFilter);
  const missingNames = review.some(row => !row.name);
  return <section className="practice-panel current-review">
    <div className="practice-line">
      <h2><ListChecks size={19} /> Worth reviewing <span>{review.length}</span></h2>
      <small>No booking through {formatDate(until, true)}</small>
    </div>
    <p className="review-notice" role="status">{notice}</p>
    {target && <FollowUpStatus target={target} onCancel={() => setTarget(undefined)} onSaved={status => {
      setReview(rows => rows.filter(row => row.appointmentId !== target.appointmentId));
      setNotice(`${target.name} is now ${status} in Zanda and has left the follow-up list.`);
      setTarget(undefined);
    }} />}
    {unchecked.length > 0 && <details className="practice-caution">
      <summary>Status not checked for {plural(unchecked.length, "client")}</summary>
      <p>These appointments stay outside the follow-up list until we can check the client’s status.</p>
      <button type="button" onClick={onCheckRemaining}>Check remaining statuses</button>
      <ul>{unchecked.map(({ appointmentId, date }, i) => <li key={appointmentId ?? `missing-${i}`}>
        {appointmentId ? <Link to={clientPath(appointmentId)}>Appointment · {formatDate(date, true)}</Link>
          : `${formatDate(date, true)} · Link unavailable`}
      </li>)}</ul>
    </details>}
    {(!historyAvailable || missingNames || unlinked > 0 || unresolved > 0) && <p className="practice-caution">
      {!historyAvailable && "Older sessions were unavailable. Usual gaps are missing. "}
      {unlinked > 0 && `Excluded ${plural(unlinked, "appointment")} without a unique client link from all figures. `}
      {unresolved > 0 && `${plural(unresolved, "appointment")} awaiting an outcome. Clients whose latest outcome is missing stay off this list. `}
      {missingNames && "Some client names were unavailable."}
    </p>}
    {review.length ? <>
      <div className="continuity-filters">
        {filters.map(([key, label]) => {
          const count = matching(key).length;
          return count > 0 && <button key={key} type="button" aria-pressed={activeFilter === key} onClick={() => setFilter(key)}>
            {label} · {count}
          </button>;
        })}
      </div>
      <table>
        <thead>
          <tr><th>Client</th><th>Reason</th><th>Last appointment</th><th>Last seen</th><th>Usual gap</th><th>Zanda</th></tr>
        </thead>
        <tbody>{selected.map((row, i) => <ReviewRow key={row.appointmentId ?? `missing-${i}`}
          row={row} today={report.today} onChange={setTarget} />)}</tbody>
      </table>
    </> : <p className="practice-note">No clients to review from the available appointments.</p>}
    <details className="practice-note">
      <summary>How clients appear here</summary>
      <p>
        Clients seen in the past six weeks appear as soon as a session is completed without a next booking.
        After {followUpDays} Perth calendar days, their row turns amber and moves to the top.
        A cancellation or no-show keeps the last visit as the starting point. If we have no completed visit on record,
        we use the missed or cancelled appointment date. The usual gap is for context only.
        Clients marked On Hold or Closed in Zanda stay off this list and Overview’s follow-up list.
        Caseload and historical figures still include their sessions.
      </p>
    </details>
  </section>;
}

export function CurrentContinuityView({ report, onCheckRemaining }: ReviewProps) {
  return <>
    <div className="practice-pair current-pair">
      <CaseloadHealth report={report} />
      <ForwardDiary report={report} />
    </div>
    <WorthReviewing report={report} onCheckRemaining={onCheckRemaining} />
  </>;
}
