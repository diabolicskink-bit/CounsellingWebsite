import { ArrowRight, CalendarClock, CalendarDays, ExternalLink, FileText, History, Receipt, StickyNote, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { daysBetween } from "../../../shared/dates";
import type { AppointmentDetail } from "../../../shared/zanda/appointments";
import { clinicalNotesByBooking, type ClientFile, type ClientSession } from "../../../shared/zanda/client";
import { reviewMinimumMinutes } from "../../../shared/zanda/session";
import { plural, relativeDay } from "../../format";
import { clientPath, formatCents } from "../appointmentFormat";
import { sessionStatus } from "../sessionTime";
import { zandaNotesUrl } from "../zandaLinks";
import type { ClientAccount } from "./clientAccount";
import type { CourseSummary } from "./clientCourse";

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="client-fact">
      <dt>{icon} {label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function BookingLink({ session, today, relativeTo }: { session: ClientSession; today: string; relativeTo?: string }) {
  const { state } = useLocation();
  const days = relativeTo ? daysBetween(relativeTo, session.date) : null;
  return <>
    <Link to={clientPath(session.id)} state={state}>
      {relativeDay(session.date, today, "full")} · {session.startAt} <ArrowRight size={13} />
    </Link>
    {days !== null && <p className="client-muted">
      {days ? `${plural(Math.abs(days), "day")} ${days > 0 ? "later" : "earlier"}` : "Same day"}
    </p>}
  </>;
}

/** The same completed-session and duration rules as the practice review. */
function SessionRecord({ booking, file, now, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; now: number; onOpenNote: (id: number) => void;
}) {
  const { state } = useLocation();
  const status = sessionStatus(booking, now);
  const check = status.past && booking.attendanceState === "Completed" && status.minutes >= reviewMinimumMinutes;
  const { notes, profile } = file;
  const note = notes && clinicalNotesByBooking(notes).get(booking.id);
  const { invoices } = booking;
  const outcome = status.label ?? booking.attendanceState;
  return <>
    <Fact icon={<CalendarClock size={15} />} label="Outcome">
      <span className="client-status" data-state={outcome}>{outcome}</span>
    </Fact>
    {(check || note) && (
      <Fact icon={<FileText size={15} />} label="Clinical note">
        {!notes ? <p className="client-muted">Notes unavailable.</p>
          : note ? <button type="button" className="client-text-button" onClick={() => onOpenNote(note.id)}>
            {note.status === "Draft" ? "Read draft" : "Read completed note"}
          </button>
          : <p data-tone="warning">No note linked</p>}
        {profile?.clientNumber && notes && (!note || note.status === "Draft") && (
          <a href={zandaNotesUrl({ clientNumber: profile.clientNumber, noteNumber: note?.number ?? null })}
            target="_blank" rel="noopener noreferrer">
            {note ? "Edit in Zanda" : "Write in Zanda"} <ExternalLink size={12} />
          </a>
        )}
      </Fact>
    )}
    {status.past && (
      <Fact icon={<Receipt size={15} />} label="Invoice">
        {!invoices ? <p className="client-muted">Invoice details unavailable.</p>
          : !invoices.length ? <p data-tone={check ? "warning" : undefined}>No invoice linked</p>
          : <Link to={clientPath(booking.id, "billing")} replace state={state}>
            {invoices.map(invoice => invoice?.status ?? "Unavailable").join(" · ")} <ArrowRight size={13} />
          </Link>}
      </Fact>
    )}
  </>;
}

export function CatchUp({ booking, file, course, account, now, onOpenNote }: {
  booking: AppointmentDetail; file: ClientFile; course: CourseSummary | null; account: ClientAccount; now: number;
  onOpenNote: (noteId: number) => void;
}) {
  const { state } = useLocation();
  const { today, unpaid, total, overdue, unknownDeadlines } = account;
  const status = sessionStatus(booking, now);
  const ended = status.past || status.closed;
  return (
    <section className="client-panel">
      <h2><History /> {ended ? "Session record" : "Prepare for this session"}</h2>
      {file.bookingNote && (
        <div className="client-booking-note"><h3><StickyNote size={15} /> Booking note</h3><p>{file.bookingNote}</p></div>
      )}
      <dl className="client-facts">
        {ended ? <SessionRecord booking={booking} file={file} now={now} onOpenNote={onOpenNote} /> : (
          <Fact icon={<CalendarClock size={15} />} label="Last session">
            {!course ? <p className="client-muted">Session history unavailable.</p>
              : course.previous ? <BookingLink session={course.previous} today={today} relativeTo={booking.date} />
              : <p>No previous completed session of {reviewMinimumMinutes}+ minutes.</p>}
          </Fact>
        )}
        <Fact icon={<CalendarDays size={15} />} label={ended ? "Next booked" : "After this"}>
          {!course ? <p className="client-muted">Bookings unavailable.</p>
            : course.next ? <BookingLink session={course.next} today={today} relativeTo={ended ? undefined : booking.date} />
            : <p>{ended ? "Nothing booked." : "No booking after this."}</p>}
        </Fact>
        <Fact icon={<Wallet size={15} />} label="Account">
          {!unpaid ? <p className="client-muted">Unpaid invoices unavailable.</p>
            : !unpaid.length ? <p>Nothing owing.</p>
            : <>
              <Link to={clientPath(booking.id, "billing")} replace state={state}>{formatCents(total)} owing <ArrowRight size={13} /></Link>
              <p className="client-muted" data-tone={overdue ? "critical" : undefined}>
                {plural(unpaid.length, "invoice")}{overdue > 0 && ` · ${overdue} overdue`}
              </p>
              {unknownDeadlines > 0 && <p data-tone="warning">Check due dates</p>}
            </>}
        </Fact>
      </dl>
    </section>
  );
}
