import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthDateKey, shiftDateKey } from "../../shared/dates";
import { appointmentsApiUrls } from "../../shared/zanda/api";
import { readPracticeReview, reviewIssues, type PracticeReview, type ReviewIssue, type UnverifiedBooking } from "../../shared/zanda/appointments";
import { reviewMinimumMinutes } from "../../shared/zanda/session";
import { DashboardShell } from "../DashboardShell";
import { formatDate, formatTime, plural } from "../format";
import { bookingName } from "../practice/appointmentFormat";
import { billingPath } from "../practice/billing/invoiceFilters";
import { matchesName } from "../practice/clients/rosterFilters";
import { schedulePath, taskFilter } from "../practice/navigation";
import useZandaResource from "../practice/useZandaResource";
import { WorkQueue } from "../practice/WorkQueue";
import useNow from "../useNow";
import { issueDetails, SessionTask } from "./SessionTask";
import "./overview.css";

const checkLabels: Record<UnverifiedBooking["reason"], string> = {
  booking: "Booking ID unavailable", outcome: "Unrecognised outcome", invoice: "Invoice link unavailable",
  note: "Conflicting client on note", links: "Note and invoice links unclear",
};

function SessionQueue({ review, today }: { review: PracticeReview; today: string }) {
  const { since, sessions, notesChecked, unverified } = review;
  const [query, setQuery] = useState("");
  const [params, setParams] = useSearchParams();
  const issue = taskFilter(params.get("issue"));
  const canCheck = (key?: ReviewIssue) => notesChecked || (key !== "note" && key !== "draft");
  const lists = reviewIssues.map(key => ({
    key, ...issueDetails[key], count: canCheck(key) ? sessions.filter(row => row.issues.includes(key)).length : null,
  }));
  const matches = sessions.filter(row => (!issue || row.issues.includes(issue))
    && (!query.trim() || matchesName(bookingName(row), query)));
  const nearCutoff = shiftDateKey(since, 2);
  const expiring = matches.filter(row => row.date <= nearCutoff).length;

  return <>
    {!notesChecked && <p className="practice-caution">Clinical notes couldn’t be checked. Refresh to try again.</p>}
    <WorkQueue<ReviewIssue | "all"> lists={lists} shortcuts={[{ key: "all", count: sessions.length, label: "All sessions" }]}
      selected={issue ?? "all"} onSelect={key => setParams(key === "all" ? {} : { issue: key })}
      query={query} onSearch={setQuery} searchLabel="Search by client name">
      <div className="queue-summary">
        <strong>{plural(matches.length, "session")} · Oldest first</strong>
        {expiring > 0 && <span>{expiring} leaving this list in the next three days</span>}
        <Link to={billingPath("unpaid")}>Review unpaid invoices <ChevronRight size={14} /></Link>
      </div>
      {matches.length
        ? <ul className="session-tasks">{matches.reverse().map(session =>
            <SessionTask key={session.id} session={session} today={today} origin={{ from: "tasks", issue }} />)}</ul>
        : <p className="queue-empty">{!canCheck(issue) ? "Note checks unavailable."
          : query.trim() ? "No matching sessions." : "No tasks found in the checks that finished."}</p>}
      <p className="practice-note">
        Sessions can appear under more than one issue. Notes and invoices are checked for completed bookings of at least {reviewMinimumMinutes} minutes.
        Update the record in Zanda and refresh to check again.
      </p>
    </WorkQueue>
    {unverified.length > 0 && <section className="practice-panel">
      <h2>Check in Zanda</h2>
      <p className="practice-note">Some details couldn’t be verified. These bookings may have additional tasks.</p>
      {unverified.map(({ date, startAt, reason }, i) => <div className="queue-summary" key={i}>
        <Link to={schedulePath(date, date)}>{formatDate(date, true)} · {startAt} <ChevronRight size={14} /></Link>
        <span>{checkLabels[reason]}</span>
      </div>)}
    </section>}
  </>;
}

function TasksForDay({ today }: { today: string }) {
  const review = useZandaResource(appointmentsApiUrls.review, readPracticeReview);
  return <DashboardShell title="Session tasks" status={review.status} onRefresh={review.retry}>
    <div className="practice-report">
      <header className="practice-heading">
        <div>
          <p className="dashboard-kicker">Day to day</p>
          <h1 className="dashboard-title">Session tasks</h1>
          {review.data && <small>Ended bookings from {formatDate(review.data.since, true)} through {formatTime(review.data.asOf)} today · Perth</small>}
        </div>
      </header>
      {review.data ? <SessionQueue review={review.data} today={today} /> :
        <section className="practice-panel practice-status">{review.status === "loading" ? "Checking sessions and notes…" : <>
          <span>Couldn’t check sessions. {review.explanation}</span><button type="button" onClick={review.retry}>Try again</button>
        </>}</section>}
    </div>
  </DashboardShell>;
}

export default function TasksPage() {
  const today = getPerthDateKey(new Date(useNow()));
  return <TasksForDay key={today} today={today} />;
}
