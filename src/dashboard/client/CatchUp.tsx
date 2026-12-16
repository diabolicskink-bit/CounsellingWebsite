import {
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
import type { AppointmentInvoice } from "../../shared/zanda/billing";
import { zandaNotesUrl } from "../practice/zandaLinks";
import type { AppointmentDetail } from "../../shared/zanda/appointments";
import type { ClientFile, ClientNote, ClientSession } from "../../shared/zanda/client";
import { formatCents } from "../practice/appointmentFormat";
import { plural, relativeDay } from "../format";
import { sessionStatus } from "../practice/sessionTime";
import type { ClientAccount } from "./clientAccount";
import { clinicalNote, courseSummary, daysBetween } from "./clientCourse";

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

function AccountFact({ account }: { account: ClientAccount }) {
  const { unpaid, total, overdue } = account;
  if (!unpaid) return <p className="client-muted">Unpaid invoices unavailable.</p>;
  if (!unpaid.length) return <p>Nothing owing.</p>;
  return (
    <p data-tone={overdue ? "critical" : undefined}>
      {formatCents(total)} unpaid across {plural(unpaid.length, "invoice")}{overdue > 0 && ` · ${overdue} overdue`}
    </p>
  );
}

function NextFact({ next, today }: { next: ClientSession | null; today: string }) {
  return next ? <p>{relativeDay(next.date, today, "full")} · {next.startAt}</p> : <p data-tone="warning">Nothing booked.</p>;
}

/** Once the session has ended, the catch-up becomes the session's own record. */
export function CatchUp({ booking, file, account, now, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; account: ClientAccount; now: number; onOpenNote: (noteId: number) => void;
}) {
  const { today } = account;
  const status = sessionStatus(booking, now);
  const { sessions, notes, bookingNote, profile } = file;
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
          {account.bookingPast && (
            <Fact icon={<Receipt size={15} />} label="Invoice">
              {!booking.invoices ? <p className="client-muted">Invoice details unavailable.</p>
                : !booking.invoices.length ? <p data-tone={completed ? "warning" : undefined}>Not invoiced.</p>
                : <p>{booking.invoices.map(invoiceSummary).join(", ")}</p>}
            </Fact>
          )}
          <Fact icon={<CalendarDays size={15} />} label="Next booked">
            {course ? <NextFact next={course.next} today={today} /> : <p className="client-muted">Bookings unavailable.</p>}
          </Fact>
          <Fact icon={<Wallet size={15} />} label="Account"><AccountFact account={account} /></Fact>
        </dl>
        {bookingNoteBlock}
      </section>
    );
  }

  const last = course?.previous;
  return (
    <section className="client-panel client-catchup">
      <h2><History /> Catch up</h2>
      {bookingNoteBlock}
      <dl className="client-facts">
        <Fact icon={<CalendarClock size={15} />} label="Last session">
          {!course ? <p className="client-muted">Session history unavailable.</p>
            : !last ? <p>No earlier completed session. This is their first.</p>
            : (
              <p>{relativeDay(last.date, today, "full")} · {plural(daysBetween(last.date, booking.date), "day")} before</p>
            )}
        </Fact>
        <Fact icon={<CalendarDays size={15} />} label="After this">
          {course ? (course.next
            ? <p>{relativeDay(course.next.date, today, "full")} · {course.next.startAt} · {plural(daysBetween(booking.date, course.next.date), "day")} later</p>
            : <p data-tone="warning">Nothing booked after this session.</p>)
            : <p className="client-muted">Bookings unavailable.</p>}
        </Fact>
        <Fact icon={<Wallet size={15} />} label="Account"><AccountFact account={account} /></Fact>
      </dl>
    </section>
  );
}

function invoiceSummary(invoice: AppointmentInvoice | null) {
  if (!invoice) return "Unavailable";
  if (invoice.status === "Deleted") return "Deleted";
  return `${invoice.number ? `#${invoice.number} ` : ""}${invoice.status}`;
}
