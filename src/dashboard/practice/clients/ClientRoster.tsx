import { useState } from "react";
import { CalendarCheck2, CalendarMinus, ChevronRight, Clock3, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { daysBetween, shiftDateKey } from "../../../shared/dates";
import {
  followUpDays, followUpStatuses, readyForFollowUp, type BookedClient, type CurrentContinuity,
} from "../../../shared/zanda/currentContinuity";
import { reviewDaysBack, reviewMinimumMinutes } from "../../../shared/zanda/session";
import { daysAgo, formatDate, formatShortDate, plural, relativeDay } from "../../format";
import { clientPath } from "../appointmentFormat";
import { tasksPath } from "../navigation";
import { WorkQueue } from "../WorkQueue";
import { Caseload } from "./Caseload";
import { FollowUpStatus, type StatusTarget } from "./FollowUpStatus";
import { followUpReasons } from "./followUpLabels";
import { matchesName, rosterLists, type ClientFilter, type RosterRow } from "./rosterFilters";

function bookedLabel({ firstSession, awaitingSecond }: BookedClient) {
  return awaitingSecond ? "Session two booked" : firstSession ? "First session booked" : "Booked";
}

type RowProps = {
  row: RosterRow;
  today: string;
  filter: ClientFilter;
  onSetStatus: (target: StatusTarget) => void;
};

function ClientRow({ row, today, filter, onSetStatus }: RowProps) {
  const { name, appointmentId, usualGap } = row;
  const client = name ?? "Name unavailable";
  const review = "reason" in row ? row : null;
  const booked = "next" in row ? row : null;
  const lastSeen = "lastSeen" in row ? row.lastSeen : row.lastCompleted;
  const statusCheck = review?.statusCheck;
  const interrupted = review?.reason === "cancelled" || review?.reason === "missed";

  return <tr data-priority={!!review && readyForFollowUp(review, today)}>
    <th scope="row">{appointmentId
      ? <Link to={clientPath(appointmentId)} state={{ from: "clients", filter }}>{client} <ChevronRight size={14} /></Link>
      : client}</th>
    <td>
      {review && <span className="current-reason" data-reason={review.reason}>{followUpReasons[review.reason]}</span>}
      {booked && <span className="current-reason" data-reason="booked">{bookedLabel(booked)}</span>}
      {interrupted && <small>{formatShortDate(review.date)}{review.awaitingSecond && " · Awaiting second visit"}</small>}
    </td>
    <td><span>Last seen </span>{lastSeen
      ? <>{daysAgo(daysBetween(lastSeen, today))}<small>{formatShortDate(lastSeen)}</small></> : "—"}</td>
    <td><span>Usual gap </span>{usualGap === null ? "—" : plural(usualGap, "day")}</td>
    <td><span>Next </span>{booked
      ? <>{relativeDay(booked.next, today)} · {booked.startAt}{booked.upcoming > 1 && <small>+{booked.upcoming - 1} more</small>}</>
      : "No booking"}</td>
    <td className="review-action">{review && appointmentId && name && statusCheck
      ? <button type="button" aria-haspopup="dialog" aria-label={`Set status for ${name} in Zanda`}
          onClick={() => onSetStatus({ appointmentId, statusCheck, name, date: review.date })}>Set status</button>
      : review && <small>Status change unavailable</small>}</td>
  </tr>;
}

type RosterProps = {
  report: CurrentContinuity;
  diary: boolean;
  filter: ClientFilter;
  onSelect: (filter: ClientFilter) => void;
  query: string;
  onSearch: (value: string) => void;
  onCheckRemaining: () => void;
};

function CoverageNotes({ report, filter, missingNames, onCheckRemaining }: Pick<RosterProps,
  "report" | "filter" | "onCheckRemaining"> & { missingNames: number }) {
  const { historyAvailable, unchecked } = report;
  if (historyAvailable && !unchecked.length && !missingNames) return null;
  return <div className="practice-caution roster-incomplete">
    {!historyAvailable && <p>Older sessions were unavailable. Last visits may be missing and usual gaps are unavailable.</p>}
    {unchecked.length > 0 && <details>
      <summary>Status not checked for {plural(unchecked.length, "client")}</summary>
      <p>These appointments stay outside follow-up until their client status is known.</p>
      <ul>{unchecked.map(({ appointmentId, date }, i) => <li key={appointmentId ?? `missing-${i}`}>
        {appointmentId ? <Link to={clientPath(appointmentId)} state={{ from: "clients", filter }}>Appointment · {formatDate(date, true)}</Link>
          : `${formatDate(date, true)} · Link unavailable`}
      </li>)}</ul>
    </details>}
    {missingNames > 0 && <p>Search excludes {plural(missingNames, "client")} whose name couldn’t be loaded.</p>}
    {(unchecked.length > 0 || missingNames > 0) &&
      <button type="button" onClick={onCheckRemaining}>Check remaining profiles</button>}
  </div>;
}

/** A status change updates this list immediately. Keep it when switching to the diary and back. */
export function ClientRoster({ report, diary, filter, onSelect, query, onSearch, onCheckRemaining }: RosterProps) {
  const { today, since, until, unlinked, unresolved } = report;
  const [review, setReview] = useState(report.review);
  const [target, setTarget] = useState<StatusTarget>();
  const [notice, setNotice] = useState("");
  const lists = rosterLists(review, report.booked, today);
  const search = query.trim();
  const selected = lists[filter];
  const shown = search ? selected.filter(row => matchesName(row.name, search)) : selected;
  const missingNames = lists.all.filter(row => !row.name).length;

  const warnings = (unlinked > 0 || unresolved > 0) && <div className="practice-caution roster-incomplete">
    {unlinked > 0 && <p>Excluded {plural(unlinked, "appointment")} without a unique client link from all figures.</p>}
    {unresolved > 0 && <p>
      {plural(unresolved, "appointment")} awaiting an outcome. Clients whose latest outcome is missing stay off follow-up.
      {" "}<Link to={tasksPath("outcome")}>Review outcomes since {formatShortDate(shiftDateKey(today, -reviewDaysBack))}</Link>
    </p>}
  </div>;

  if (diary) return <>{warnings}<Caseload report={report} /></>;

  return <>
    {warnings}
    <CoverageNotes report={report} filter={filter} missingNames={missingNames} onCheckRemaining={onCheckRemaining} />
    <WorkQueue<ClientFilter>
      lists={[
        { key: "all", label: "All current", count: lists.all.length, icon: UsersRound, detail: "Follow-ups and bookings" },
        { key: "followUp", label: "Priority", count: lists.followUp.length, icon: Clock3, detail: `Follow up · ${followUpDays}+ days` },
        { key: "unbooked", label: "No booking", count: lists.unbooked.length, icon: CalendarMinus, detail: "Includes priority clients" },
        { key: "booked", label: "Booked", count: lists.booked.length, icon: CalendarCheck2, detail: `Through ${formatDate(until, true)}` },
      ]}
      shortcuts={[
        { key: "new", label: "New clients", count: lists.new.length },
        { key: "second", label: "No second booking", count: lists.second.length },
        { key: "interrupted", label: "Cancelled or missed", count: lists.interrupted.length },
      ]}
      selected={filter} onSelect={onSelect} searchLabel="Search this list by name" query={query} onSearch={onSearch}>
      <div className="queue-summary">
        <strong>{search && `${shown.length} of `}{plural(selected.length, "client")}</strong>
        <span>Follow-up since {formatShortDate(since)} · Bookings through {formatDate(until, true)}</span>
      </div>
      <p className="review-notice" role="status">{notice}</p>
      {target && <FollowUpStatus target={target} onCancel={() => setTarget(undefined)} onSaved={status => {
        setReview(current => current.filter(row => row.appointmentId !== target.appointmentId));
        setNotice(`${target.name} is now ${status} in Zanda and has left the follow-up list.`);
        setTarget(undefined);
      }} />}
      {shown.length ? <table className="client-roster">
        <thead>
          <tr><th>Client</th><th>Status</th><th>Last seen</th><th>Usual gap</th><th>Next session</th><th>Zanda</th></tr>
        </thead>
        <tbody>{shown.map((row, i) => <ClientRow key={row.appointmentId ?? `missing-${i}`} row={row}
          today={today} filter={filter} onSetStatus={setTarget} />)}</tbody>
      </table> : <div className="queue-empty">
        {search ? "No names match in this list." : "No clients in this list from the appointments checked."}
        {filter !== "all" && <button type="button" onClick={() => onSelect("all")}>
          {search ? "Search all current clients" : "See all current clients"}
        </button>}
      </div>}
      <details className="practice-note roster-guide">
        <summary>Who’s on these lists?</summary>
        <p>
          Clients with no booking in the next six weeks appear when their latest appointment ends, including
          cancellations and no-shows. After {followUpDays} Perth calendar days since their last completed visit they get priority.
          If there’s no known visit, priority starts from the missed or cancelled appointment. The usual gap
          is for context. Only appointments of {reviewMinimumMinutes}+ minutes count.
        </p>
        <p>
          New clients have a first session booked or are awaiting a second visit. Clients marked
          {" "}{followUpStatuses.join(" or ")} in Zanda leave follow-up here and on Today.
          Future bookings and coverage totals still include them.
        </p>
      </details>
    </WorkQueue>
  </>;
}
