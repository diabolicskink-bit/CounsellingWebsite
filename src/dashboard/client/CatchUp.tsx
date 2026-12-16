import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  FileText,
  History,
  Receipt,
  StickyNote,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { getPerthDateKey } from "../../shared/dates";
import { isOverdue, type AppointmentInvoice } from "../../shared/zanda/billing";
import { zandaNotesUrl } from "../practice/zandaLinks";
import type { AppointmentDetail } from "../../shared/zanda/appointments";
import type { ClientFile, ClientNote, ClientSession } from "../../shared/zanda/client";
import { formatCents } from "../practice/appointmentFormat";
import { formatDate, plural, relativeDay } from "../format";
import { sessionStatus } from "../practice/sessionTime";
import { catchUp, clinicalNote, courseSummary, daysBetween } from "./clientCourse";
import useNow from "../useNow";

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="client-fact">
      <dt>{icon} {label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function NoteLink({ note, onOpenNote }: { note: ClientNote; onOpenNote: (id: number) => void }) {
  return (
    <button type="button" className="client-text-button" onClick={() => onOpenNote(note.id)}>
      {note.status === "Draft" ? "Read draft note" : "Read note"}
    </button>
  );
}

function AccountFact({ unpaid, today }: { unpaid: ClientFile["unpaid"]; today: string }) {
  if (!unpaid) return <p className="client-muted">Unpaid invoices unavailable.</p>;
  if (!unpaid.length) return <p>Nothing owing.</p>;
  const total = unpaid.reduce((sum, invoice) => sum + invoice.balance, 0);
  const overdue = unpaid.filter(invoice => isOverdue(invoice, today)).length;
  return (
    <p data-tone={overdue ? "critical" : undefined}>
      {formatCents(total)} unpaid across {plural(unpaid.length, "invoice")}{overdue > 0 && ` · ${overdue} overdue`}
    </p>
  );
}

function NextFact({ next, today }: { next: ClientSession | null; today: string }) {
  return next ? <p>{relativeDay(next.date, today, "full")} · {next.startAt}</p> : <p data-tone="warning">Nothing booked.</p>;
}

/**
 * The quick read before a session: last session, anything that happened since, what follows and
 * money owed. Once the session has ended it becomes the session's own record instead.
 */
export function CatchUp({ booking, file, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; onOpenNote: (noteId: number) => void;
}) {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const status = sessionStatus(booking, now);
  const { sessions, notes, bookingNote, unpaid, profile } = file;
  const course = sessions && courseSummary(sessions, booking, now);
  const ended = status.past || status.closed;
  const bookingNoteBlock = bookingNote && (
    <div className="client-booking-note"><h3><StickyNote size={15} /> Booking note</h3><p>{bookingNote}</p></div>
  );

  if (ended) {
    const own = notes && clinicalNote(notes, booking.id);
    const completed = booking.attendanceState === "Completed" || status.unrecorded;
    return (
      <section className="client-panel">
        <h2><History /> This session</h2>
        <dl className="client-facts">
          <Fact icon={<CalendarClock size={15} />} label="Outcome">
            <span className="client-status" data-state={status.label ?? booking.attendanceState}>
              {status.label ?? booking.attendanceState}
            </span>
          </Fact>
          {completed && (
            <Fact icon={<FileText size={15} />} label="Note">
              {!notes ? <p className="client-muted">Notes unavailable.</p>
                : own ? <p>{own.status === "Draft" ? "Draft only" : "Completed"} · <NoteLink note={own} onOpenNote={onOpenNote} /></p>
                : (
                  <p data-tone="warning">No clinical note yet
                    {profile?.clientNumber && <> · <a href={zandaNotesUrl({ clientNumber: profile.clientNumber, noteNumber: null })}
                      target="_blank" rel="noopener noreferrer">Write in Zanda <ExternalLink size={12} /></a></>}
                  </p>
                )}
            </Fact>
          )}
          <Fact icon={<Receipt size={15} />} label="Invoice">
            {!booking.invoices ? <p className="client-muted">Invoice details unavailable.</p>
              : !booking.invoices.length ? <p data-tone={completed ? "warning" : undefined}>Not invoiced.</p>
              : <p>{booking.invoices.map(invoiceSummary).join(", ")}</p>}
          </Fact>
          <Fact icon={<CalendarDays size={15} />} label="Next booked">
            {course ? <NextFact next={course.next} today={today} /> : <p className="client-muted">Bookings unavailable.</p>}
          </Fact>
          <Fact icon={<Wallet size={15} />} label="Account"><AccountFact unpaid={unpaid} today={today} /></Fact>
        </dl>
        {bookingNoteBlock}
      </section>
    );
  }

  const since = sessions && catchUp(sessions, notes, booking, now);
  return (
    <section className="client-panel client-catchup">
      <h2><History /> Catch up</h2>
      {bookingNoteBlock}
      <dl className="client-facts">
        <Fact icon={<CalendarClock size={15} />} label="Last session">
          {!since ? <p className="client-muted">Session history unavailable.</p>
            : !since.last ? <p>No earlier completed session. This is their first.</p>
            : (
              <p>{relativeDay(since.last.date, today, "full")} · {plural(daysBetween(since.last.date, booking.date), "day")} before</p>
            )}
        </Fact>
        {since?.last && (
          <Fact icon={<AlertTriangle size={15} />} label="Since then">
            {!since.missed.length && !since.notes.length ? <p>Nothing else recorded.</p> : (
              <ul className="client-since">
                {since.missed.map(session => {
                  const label = sessionStatus(session, now).label ?? session.attendanceState;
                  return (
                    <li key={session.id}>
                      <span className="client-status" data-state={label}>{label}</span>
                      {formatDate(session.date, true)} · {session.startAt}{session.reason && ` · ${session.reason}`}
                    </li>
                  );
                })}
                {since.notes.map(note => (
                  <li key={note.id}>
                    <span className="client-status">{note.type} note</span>
                    <button type="button" className="client-text-button" onClick={() => onOpenNote(note.id)}>{note.name}</button>
                    {note.date && ` · ${formatDate(note.date, true)}`}
                  </li>
                ))}
              </ul>
            )}
          </Fact>
        )}
        <Fact icon={<CalendarDays size={15} />} label="After this">
          {course ? (course.next
            ? <p>{relativeDay(course.next.date, today, "full")} · {course.next.startAt} · {plural(daysBetween(booking.date, course.next.date), "day")} later</p>
            : <p data-tone="warning">Nothing booked after this session.</p>)
            : <p className="client-muted">Bookings unavailable.</p>}
        </Fact>
        <Fact icon={<Wallet size={15} />} label="Account"><AccountFact unpaid={unpaid} today={today} /></Fact>
      </dl>
    </section>
  );
}

function invoiceSummary(invoice: AppointmentInvoice | null) {
  if (!invoice) return "Unavailable";
  if (invoice.status === "Deleted") return "Deleted";
  return `${invoice.number ? `#${invoice.number} ` : ""}${invoice.status}`;
}
