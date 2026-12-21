import { useState } from "react";
import { ArrowUpRight, CalendarDays, ListChecks, Search, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { daysBetween } from "../../../shared/dates";
import { sum } from "../../../shared/statistics";
import {
  followUpDays, followUpStatuses, readyForFollowUp,
  type BookedClient, type ContinuityReview, type CurrentContinuity,
} from "../../../shared/zanda/currentContinuity";
import { initialFlag, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { cssPercent, daysAgo, formatDate, formatShortDate, plural, relativeDay } from "../../format";
import { clientPath } from "../appointmentFormat";
import { percent } from "../report/reportNumbers";
import { FollowUpStatus, type StatusTarget } from "./FollowUpStatus";
import { followUpReasons } from "./followUpLabels";
import "./caseload.css";

type ReportProps = { report: CurrentContinuity };

function CaseloadHealth({ report }: ReportProps) {
  const { active, oneBooking, multipleBookings, unbooked, initial, initialOnly, initialBooked } = report;
  const booked = oneBooking + multipleBookings;
  const ring = `conic-gradient(var(--report-purple) ${cssPercent(oneBooking, active)},
    var(--mint) 0 ${cssPercent(booked, active)}, var(--report-line) 0)`;
  return <section className="practice-panel current-health">
    <div className="practice-line">
      <h2><UsersRound size={19} /> Caseload health</h2>
      <small>{formatShortDate(report.since)} – {formatDate(report.today, true)}</small>
    </div>
    <div className="current-coverage">
      <div className="current-ring" style={{ background: ring }}>
        <strong>{percent(booked, active)}</strong>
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

function ForwardDiary({ report: { today, until, weeks } }: ReportProps) {
  const [selected, setSelected] = useState(0);
  const week = weeks[selected];
  const totals = weeks.map(row => row.initial + row.other);
  const sessions = sum(totals);
  const initial = sum(weeks.map(row => row.initial));
  const maximum = Math.max(1, ...totals);

  return <section className="practice-panel current-diary">
    <div className="practice-line">
      <h2><CalendarDays size={19} /> Forward diary</h2>
      <small>{formatShortDate(today)} – {formatDate(until, true)}</small>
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
            aria-label={`${formatShortDate(row.start)} – ${formatShortDate(row.end)} · ${row.initial} initial · ${row.other} other`}
            onFocus={() => setSelected(i)} onMouseEnter={() => setSelected(i)} onClick={() => setSelected(i)}>
            <span>
              <b>{totals[i]}</b>
              {row.initial > 0 && <i style={{ height: cssPercent(row.initial, maximum) }} />}
              <i style={{ height: cssPercent(row.other, maximum) }} />
            </span>
            <small>{formatShortDate(row.start)}</small>
          </button>
        ))}
      </div>
      <div className="diary-detail">
        <strong>{formatShortDate(week.start)} – {formatShortDate(week.end)}</strong>
        <span>{plural(week.clients, "client")} · {week.initial} initial · {week.other} other</span>
      </div>
    </> : <div className="diary-empty">No sessions booked in the next six weeks.</div>}
    <p className="practice-note">
      Both panels count bookings of {reviewMinimumMinutes}+ minutes over the next six weeks, including sessions
      underway today. The <b>{initialFlag}</b> flag identifies initial sessions.
    </p>
  </section>;
}

/** One current client: either unbooked and worth following up, or booked ahead. */
type RosterRow = {
  key: string;
  name: string | null;
  appointmentId: number | null;
  lastSeen: string | null;
  usualGap: number | null;
} & ({ review: ContinuityReview; booked?: undefined } | { booked: BookedClient; review?: undefined });

/** Follow-up rows keep their priority order and come first. Booked clients follow, soonest first. */
function rosterRows(review: ContinuityReview[], booked: BookedClient[]): RosterRow[] {
  return [
    ...review.map((row, i): RosterRow => ({
      key: `review-${row.appointmentId ?? `missing-${i}`}`, name: row.name, appointmentId: row.appointmentId,
      lastSeen: row.lastCompleted, usualGap: row.usualGap, review: row,
    })),
    ...booked.map((row, i): RosterRow => ({
      key: `booked-${row.appointmentId ?? `missing-${i}`}`, name: row.name, appointmentId: row.appointmentId,
      lastSeen: row.lastSeen, usualGap: row.usualGap, booked: row,
    })),
  ];
}

const rosterFilters = [
  ["all", "Everyone"], ["followUp", `Follow up · ${followUpDays}+ days`], ["unbooked", "No booking"],
  ["booked", "Booked"], ["new", "New clients"],
] as const;
type RosterFilter = typeof rosterFilters[number][0];

function isNewClient({ review, booked }: RosterRow) {
  return !!(review?.awaitingSecond || booked?.firstSession || booked?.awaitingSecond);
}

function bookedLabel({ firstSession, awaitingSecond }: BookedClient) {
  return firstSession ? "First session booked" : awaitingSecond ? "Session two booked" : "Booked";
}

type RowProps = { row: RosterRow; today: string; onSetStatus: (target: StatusTarget) => void };

function RosterRowView({ row, today, onSetStatus }: RowProps) {
  const { name, appointmentId, lastSeen, usualGap, review, booked } = row;
  const client = name ?? "Name unavailable";
  const statusCheck = review?.statusCheck;
  const interrupted = review && (review.reason === "cancelled" || review.reason === "missed");
  return <tr data-priority={review ? readyForFollowUp(review, today) : false}>
    <th scope="row">{appointmentId
      ? <Link to={clientPath(appointmentId)} state={{ from: "clients" }}>{client} <ArrowUpRight size={14} /></Link>
      : client}</th>
    <td>
      {review ? <span className="current-reason" data-reason={review.reason}>{followUpReasons[review.reason]}</span>
        : <span className="current-reason" data-reason={isNewClient(row) ? "new" : "booked"}>{bookedLabel(booked)}</span>}
      {interrupted && <small>{formatShortDate(review.date)}</small>}
      {review?.awaitingSecond && review.reason !== "initial" && <small>Awaiting second visit</small>}
    </td>
    <td>
      <span>Last seen </span>{lastSeen ? <>{daysAgo(daysBetween(lastSeen, today))}<small>{formatShortDate(lastSeen)}</small></> : "—"}
    </td>
    <td>
      <span>Next </span>{booked ? <>{relativeDay(booked.next, today)} · {booked.startAt}
        {booked.upcoming > 1 && <small>+{booked.upcoming - 1} more</small>}</> : "Not booked"}
    </td>
    <td><span>Usual gap </span>{usualGap === null ? "—" : plural(usualGap, "day")}</td>
    <td className="review-action">{review && appointmentId && name && statusCheck
      ? <button type="button" aria-haspopup="dialog" aria-label={`Set status for ${name} in Zanda`}
          onClick={() => onSetStatus({ appointmentId, statusCheck, name, date: review.date })}>Set status</button>
      : review && <small>Status change unavailable</small>}</td>
  </tr>;
}

function ClientRoster({ report, onCheckRemaining }: ReportProps & { onCheckRemaining: () => void }) {
  const { today, since, until, historyAvailable, unlinked, unresolved, unchecked } = report;
  const [review, setReview] = useState(report.review);
  const [target, setTarget] = useState<StatusTarget>();
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<RosterFilter>("all");
  const [query, setQuery] = useState("");
  const rows = rosterRows(review, report.booked);
  function rowsFor(key: RosterFilter) {
    switch (key) {
      case "all": return rows;
      case "followUp": return rows.filter(row => row.review && readyForFollowUp(row.review, today));
      case "unbooked": return rows.filter(row => row.review);
      case "booked": return rows.filter(row => row.booked);
      case "new": return rows.filter(isNewClient);
    }
  }
  // A filter emptied by a status change falls back to every row.
  const activeFilter = rowsFor(filter).length ? filter : "all";
  const search = query.trim().toLowerCase();
  const shown = rowsFor(activeFilter).filter(row => !search || row.name?.toLowerCase().includes(search));
  const missingNames = rows.filter(row => !row.name).length;

  return <section className="practice-panel current-review">
    <div className="practice-line">
      <h2><ListChecks size={19} /> Current clients <span>{rows.length}</span></h2>
      <small>Follow-up since {formatShortDate(since)} · Bookings through {formatDate(until, true)}</small>
    </div>
    <p className="review-notice" role="status">{notice}</p>
    {target && <FollowUpStatus target={target} onCancel={() => setTarget(undefined)} onSaved={status => {
      setReview(current => current.filter(row => row.appointmentId !== target.appointmentId));
      setNotice(`${target.name} is now ${status} in Zanda and has left the follow-up list.`);
      setTarget(undefined);
    }} />}
    {(unchecked.length > 0 || missingNames > 0) && <div className="practice-caution roster-incomplete">
      {unchecked.length > 0 && <details>
        <summary>Status not checked for {plural(unchecked.length, "client")}</summary>
        <p>These appointments stay outside the follow-up list until we can check the client’s status.</p>
        <ul>{unchecked.map(({ appointmentId, date }, i) => <li key={appointmentId ?? `missing-${i}`}>
          {appointmentId ? <Link to={clientPath(appointmentId)} state={{ from: "clients" }}>Appointment · {formatDate(date, true)}</Link>
            : `${formatDate(date, true)} · Link unavailable`}
        </li>)}</ul>
      </details>}
      {missingNames > 0 && <p>Search excludes {plural(missingNames, "client")} whose name couldn’t be loaded.</p>}
      <button type="button" onClick={onCheckRemaining}>Check remaining profiles</button>
    </div>}
    {(!historyAvailable || unlinked > 0 || unresolved > 0) && <p className="practice-caution">
      {!historyAvailable && "Older sessions were unavailable. Last visits may be missing and usual gaps are unavailable. "}
      {unlinked > 0 && `Excluded ${plural(unlinked, "appointment")} without a unique client link from all figures. `}
      {unresolved > 0 && `${plural(unresolved, "appointment")} awaiting an outcome. Clients whose latest outcome is missing stay off the follow-up list.`}
    </p>}
    {rows.length ? <>
      <div className="roster-tools">
        <label className="roster-search">
          <Search size={15} />
          <input type="search" value={query} placeholder="Find a client" aria-label="Find a client by name"
            onChange={event => setQuery(event.target.value)} />
        </label>
        <div className="continuity-filters">
          {rosterFilters.map(([key, label]) => {
            const count = rowsFor(key).length;
            return (count > 0 || key === "all") && <button key={key} type="button" aria-pressed={activeFilter === key}
              onClick={() => setFilter(key)}>{label} · {count}</button>;
          })}
        </div>
      </div>
      {shown.length ? <table>
        <thead>
          <tr><th>Client</th><th>Status</th><th>Last seen</th><th>Next session</th><th>Usual gap</th><th>Zanda</th></tr>
        </thead>
        <tbody>{shown.map(row => <RosterRowView key={row.key} row={row} today={today} onSetStatus={setTarget} />)}</tbody>
      </table> : <p className="practice-note">No current clients match “{query.trim()}”.</p>}
    </> : <p className="practice-note">No follow-ups or upcoming bookings from the appointments checked.</p>}
    <details className="practice-note">
      <summary>How this list works</summary>
      <p>
        Follow-ups appear first, followed by clients with bookings in the next six weeks, soonest first.
        A completed session without a next booking appears immediately. After {followUpDays} Perth calendar days the
        row turns amber and moves to the top. Cancellations and no-shows count from the last completed visit, or
        from the missed or cancelled appointment if there’s no earlier visit on record. The usual gap is for context only.
        Clients marked {followUpStatuses.join(" or ")} in Zanda leave follow-up here and on Overview.
        Upcoming bookings and reports still include them.
      </p>
    </details>
  </section>;
}

/** The current caseload: coverage, the diary ahead and every current client. */
export function CaseloadView({ report, onCheckRemaining }: ReportProps & { onCheckRemaining: () => void }) {
  return <>
    <div className="practice-pair current-pair">
      <CaseloadHealth report={report} />
      <ForwardDiary report={report} />
    </div>
    <ClientRoster report={report} onCheckRemaining={onCheckRemaining} />
  </>;
}
