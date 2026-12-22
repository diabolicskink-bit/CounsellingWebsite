import { ArrowRight, CalendarClock, FileText, History } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import type { AppointmentDetail } from "../../../shared/zanda/appointments";
import { invoiceStatus } from "../../../shared/zanda/billing";
import { clinicalNotesByBooking, type ClientFile, type ClientSession, type SessionInvoice } from "../../../shared/zanda/client";
import { reviewMinimumMinutes } from "../../../shared/zanda/session";
import { formatDate, plural } from "../../format";
import { clientPath, formatCents, formatMinutes } from "../appointmentFormat";
import { InvoiceNumber } from "../InvoiceNumber";
import { sessionStatus } from "../sessionTime";
import { sessionOutcome, type CourseSummary, type SessionOutcome } from "./clientCourse";

const stripLimit = 60;
const outcomeLabels: Record<SessionOutcome, string> = {
  completed: "Completed",
  noShow: "No show",
  late: "Late cancellation",
  withdrawn: "Cancelled or moved",
  unrecorded: "No outcome",
  upcoming: "Booked",
  other: "Other",
};

/** The strip shows all types of bookings, oldest to newest. A dot reopens that booking. */
function SessionStrip({ sessions, anchorId, now }: { sessions: ClientSession[]; anchorId: number; now: number }) {
  const { state } = useLocation();
  const shown = sessions.slice(-stripLimit);
  const outcomes = new Set<SessionOutcome>();
  return (
    <div className="client-strip-wrap">
      <div className="client-strip">
        {sessions.length > shown.length && <span>+{sessions.length - shown.length}</span>}
        {shown.map(session => {
          const outcome = sessionOutcome(session, now);
          outcomes.add(outcome);
          const current = session.id === anchorId;
          const label = `${formatDate(session.date, true)} ${session.startAt} · ${outcomeLabels[outcome]}${current ? " · this booking" : ""}`;
          return (
            <Link key={session.id} to={clientPath(session.id)} replace={current} state={state} aria-label={label} title={label}>
              <i data-outcome={outcome} data-anchor={current || undefined} />
            </Link>
          );
        })}
      </div>
      <ul className="client-legend">
        {[...outcomes].map(outcome => (
          <li key={outcome}><i data-outcome={outcome} /> {outcomeLabels[outcome]}</li>
        ))}
      </ul>
    </div>
  );
}

export function CoursePanel({ booking, sessions, course, now, inHistory }: {
  booking: AppointmentDetail; sessions: ClientSession[] | null; course: CourseSummary | null; now: number; inHistory?: boolean;
}) {
  const { state } = useLocation();
  if (!course || !sessions) return <p className="client-message">Session history unavailable.</p>;
  const { counts, first, attendance, usualGap } = course;
  return (
    <section className="client-panel">
      <div className="client-panel-head">
        <h2><History /> Attendance</h2>
        {!inHistory && (
          <Link to={clientPath(booking.id, "history")} replace state={state}>History <ArrowRight size={14} /></Link>
        )}
      </div>
      <dl className="client-stats">
        <div><dt>Completed</dt><dd>{counts.completed}</dd></div>
        <div><dt>Attended</dt><dd>{attendance === null ? "–" : `${Math.round(attendance * 100)}%`}</dd></div>
        <div><dt>Usual gap</dt><dd>{usualGap === null ? "–" : plural(usualGap, "day")}</dd></div>
      </dl>
      <p className="client-muted">
        Sessions of {reviewMinimumMinutes}+ minutes.{first && ` First visit ${formatDate(first.date, true)}.`}
        {" "}{plural(counts.noShow, "no-show")} · {plural(counts.late, "late cancellation")}.
      </p>
      {sessions.length > 0 && <SessionStrip sessions={sessions} anchorId={booking.id} now={now} />}
    </section>
  );
}

function BookingInvoice({ invoice }: { invoice: SessionInvoice | null }) {
  if (!invoice) return <span className="client-muted">Invoice unavailable</span>;
  const { number, totals } = invoice;
  const status = totals && invoiceStatus(totals);
  return (
    <div className="client-session-invoice">
      <InvoiceNumber number={number} />
      {totals && status ? <>
        <strong>{formatCents(totals.charges)}</strong>
        <span className="client-status" data-state={status}>{status}</span>
        {status === "Part paid" && <small>{formatCents(totals.balance)} owing</small>}
        {status === "Credit" && <small>{formatCents(-totals.balance)} credit</small>}
      </> : <span className="client-muted">Amount unavailable</span>}
    </div>
  );
}

export function SessionHistory({ booking, file, course, now, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; course: CourseSummary | null; now: number; onOpenNote: (noteId: number) => void;
}) {
  const { state } = useLocation();
  const [filter, setFilter] = useState("");
  const [year, setYear] = useState("");
  const { sessions, notes } = file;
  if (!sessions) return <p className="client-message">Session history unavailable.</p>;
  if (!sessions.length) return <p className="client-message">No bookings found.</p>;
  const notesByBooking = notes && clinicalNotesByBooking(notes);
  const newest = [...sessions].reverse();
  const years = new Set(newest.map(session => session.date.slice(0, 4)));
  const outcomes = new Set(newest.map(session => sessionOutcome(session, now)));
  const listed = newest.filter(session => session.date.startsWith(year) && (!filter || sessionOutcome(session, now) === filter));

  return <>
    <CoursePanel booking={booking} sessions={sessions} course={course} now={now} inHistory />
    <section className="client-panel">
      <div className="client-panel-head">
        <h2><CalendarClock /> Bookings · {listed.length}</h2>
        <div className="client-filters">
          <select aria-label="Booking year" value={year} onChange={event => setYear(event.target.value)}>
            <option value="">All years</option>
            {[...years].map(value => <option key={value}>{value}</option>)}
          </select>
          <select aria-label="Booking outcome" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">All outcomes</option>
            {[...outcomes].map(outcome => <option key={outcome} value={outcome}>{outcomeLabels[outcome]}</option>)}
          </select>
        </div>
      </div>
      {!notes && <p className="client-muted">Linked notes unavailable.</p>}
      {!listed.length && <p className="client-muted">No bookings match both filters.</p>}
      <ul className="client-sessions">
        {listed.map(session => {
          const anchor = session.id === booking.id;
          const status = sessionStatus(session, now);
          const label = status.label ?? (status.current ? "In progress" : "Booked");
          const note = notesByBooking?.get(session.id);
          return (
            <li key={session.id} data-anchor={anchor || undefined}>
              <div className="client-session-date">
                <Link to={clientPath(session.id)} replace={anchor} state={state}>
                  {formatDate(session.date, true)} · {session.startAt} <ArrowRight size={14} />
                </Link>
                {(anchor || session.reason || session.flag) && (
                  <small>{[anchor && "This booking", session.flag, session.reason].filter(Boolean).join(" · ")}</small>
                )}
              </div>
              <span className="client-muted">{[formatMinutes(status.minutes), session.location].filter(Boolean).join(" · ")}</span>
              <span className="client-status" data-state={label}>{label}</span>
              <div className="client-session-invoices">
                {!session.invoices ? <span className="client-muted">Invoices unavailable</span>
                  : !session.invoices.length ? <span className="client-muted">No invoice</span>
                  : session.invoices.map((invoice, i) => <BookingInvoice key={i} invoice={invoice} />)}
              </div>
              {note && (
                <button type="button" className="client-text-button" data-draft={note.status === "Draft" || undefined}
                  onClick={() => onOpenNote(note.id)}>
                  <FileText size={15} /> {note.status === "Draft" ? "Draft" : "Read note"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  </>;
}
