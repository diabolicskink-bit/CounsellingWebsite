import {
  AlertTriangle, CalendarClock, CalendarDays, Check, Copy, ExternalLink, FileText, Globe2, History, Mail, MapPin,
  Phone, Receipt, StickyNote, UserRound, Wallet,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import {
  zandaNotesUrl,
  type AppointmentClientDetail,
  type AppointmentDetail,
} from "../../contracts/appointmentContract";
import { isOverdue, zandaInvoiceUrl, type AppointmentInvoice } from "../../contracts/billingContract";
import { sessionNote, type ClientFile, type ClientNote, type ClientProfile, type ClientSession } from "../../contracts/clientContract";
import { formatCents, formatDate } from "./analyticsFormatters";
import { appointmentTiming, clientSessionTime, sessionStatus } from "./briefingTime";
import { catchUp, courseSummary, daysBetween, sessionOutcome, type SessionOutcome } from "./clientCourse";
import { formatMinutes, plural, relativeDay } from "./overviewFormat";
import useNow from "./useNow";

const shortDate = (date: string) => formatDate(date, true);
const perth = "Australia/Perth";
const stripLimit = 60;
const listedSessions = 8;

const outcomeLabels: Record<SessionOutcome, string> = {
  completed: "Completed",
  noShow: "No show",
  late: "Late cancellation",
  withdrawn: "Cancelled or moved",
  unrecorded: "No outcome",
  upcoming: "Booked",
  other: "Other",
};

function ContactValue({ value, type }: { value: string; type: "phone" | "email" }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 2_500);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <span className="client-contact">
      {type === "phone" ? <Phone size={15} /> : <Mail size={15} />}
      <span>{value}</span>
      <button type="button" title={`Copy ${type}`} aria-label={`Copy ${type}`} onClick={copy}>
        {result === "copied" ? <Check size={14} /> : result === "failed" ? "Select to copy" : <Copy size={14} />}
      </button>
    </span>
  );
}

function sessionDay(date: string, today: string) {
  const relative = relativeDay(date, today, true);
  return /^(Today|Tomorrow|Yesterday)$/.test(relative) ? relative : formatDate(date);
}

/** Who the client is and when this booking is. Renders from the booking before the client file loads. */
export function ClientHero({ booking, client, file }: {
  booking: AppointmentDetail; client: AppointmentClientDetail | null; file: ClientFile | undefined;
}) {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const status = sessionStatus(booking, now);
  const profile = file?.profile ?? null;
  const number = file?.sessions ? courseSummary(file.sessions, booking, now).number : null;
  const name = client?.name ?? booking.group ?? (booking.clients.length ? "Name unavailable" : "No client linked");
  const facts = [
    client?.pronouns, client && client.age !== null && `Age ${client.age}`, profile?.genderIdentity,
    client?.clientType, client?.status,
  ].filter(Boolean);
  const elsewhere = client?.timeZone && client.timeZone !== perth ? client.timeZone : null;
  const elapsed = status.current ? (now - status.start) / (status.finish - status.start) : 0;

  return (
    <header className="client-hero">
      <div className="client-who">
        <p className="client-eyebrow">
          {[profile?.clientNumber && `Client #${profile.clientNumber}`, client?.since && `Added ${shortDate(client.since)}`]
            .filter(Boolean).join(" · ") || "Client"}
        </p>
        <h1>{name}</h1>
        {facts.length > 0 && <p className="client-facts-line">{facts.join(" · ")}</p>}
        <div className="client-reach">
          {client?.phone && <ContactValue type="phone" value={client.phone} />}
          {client?.email && <ContactValue type="email" value={client.email} />}
          {client && !client.phone && !client.email && <span className="client-muted">No phone or email recorded</span>}
          {elsewhere && (
            <span className="client-contact" title={elsewhere}>
              <Globe2 size={15} /> Their time {clientSessionTime(booking, elsewhere)}
            </span>
          )}
        </div>
        <div className="client-chips">
          {profile?.archived && <span data-tone="warning">Archived in Zanda</span>}
          {booking.group && client?.name && <span>{booking.group}</span>}
          {profile?.clientNumber && (
            <a href={zandaNotesUrl({ clientNumber: profile.clientNumber, noteNumber: null })} target="_blank" rel="noopener noreferrer">
              Notes in Zanda <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
      <aside className="client-session" data-current={status.current}>
        <p className="client-session-eyebrow">
          <CalendarDays size={15} /> {number ? `Session ${number}` : "Booking"} · {sessionDay(booking.date, today)}
        </p>
        <strong>{booking.startAt}–{booking.endAt}{status.overnight && <small> +1 day</small>}</strong>
        <p>{appointmentTiming(booking, now)} · {formatMinutes(status.minutes)} · Perth time</p>
        {status.current && <div className="client-progress"><i style={{ width: `${elapsed * 100}%` }} /></div>}
        <div className="client-session-tags">
          {status.label && <span className="client-status" data-state={status.label}>{status.label}</span>}
          {booking.location && <span><MapPin size={13} /> {booking.location}</span>}
          {booking.flag && <span>{booking.flag}</span>}
          {booking.recurring && <span>Recurring</span>}
          {!status.past && booking.reminder === false && <span>No reminder scheduled</span>}
        </div>
      </aside>
    </header>
  );
}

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
  return next ? <p>{sessionDay(next.date, today)} · {next.startAt}</p> : <p data-tone="warning">Nothing booked.</p>;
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
    const own = notes && sessionNote(notes, booking.id);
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
  const lastNote = since?.last && notes && sessionNote(notes, since.last.id);
  return (
    <section className="client-panel client-catchup">
      <h2><History /> Catch up</h2>
      {bookingNoteBlock}
      <dl className="client-facts">
        <Fact icon={<CalendarClock size={15} />} label="Last session">
          {!since ? <p className="client-muted">Session history unavailable.</p>
            : !since.last ? <p>No earlier completed session. This is their first.</p>
            : (
              <p>
                {sessionDay(since.last.date, today)} · {plural(daysBetween(since.last.date, booking.date), "day")} before
                {lastNote ? <> · <NoteLink note={lastNote} onOpenNote={onOpenNote} /></> : notes && " · no clinical note"}
              </p>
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
                      {shortDate(session.date)} · {session.startAt}{session.reason && ` · ${session.reason}`}
                    </li>
                  );
                })}
                {since.notes.map(note => (
                  <li key={note.id}>
                    <span className="client-status">{note.type} note</span>
                    <button type="button" className="client-text-button" onClick={() => onOpenNote(note.id)}>{note.name}</button>
                    {note.date && ` · ${shortDate(note.date)}`}
                  </li>
                ))}
              </ul>
            )}
          </Fact>
        )}
        <Fact icon={<CalendarDays size={15} />} label="After this">
          {course ? (course.next
            ? <p>{sessionDay(course.next.date, today)} · {course.next.startAt} · {plural(daysBetween(booking.date, course.next.date), "day")} later</p>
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

function SessionStrip({ sessions, anchorId, now }: { sessions: ClientSession[]; anchorId: number; now: number }) {
  const shown = sessions.slice(-stripLimit);
  const counts = new Map<SessionOutcome, number>();
  for (const session of sessions) {
    const outcome = sessionOutcome(session, now);
    counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
  }
  return (
    <div className="client-strip-wrap">
      <div className="client-strip">
        {sessions.length > shown.length && <span>+{sessions.length - shown.length}</span>}
        {shown.map(session => {
          const outcome = sessionOutcome(session, now);
          return (
            <i key={session.id} data-outcome={outcome} data-anchor={session.id === anchorId || undefined}
              title={`${shortDate(session.date)} ${session.startAt} · ${outcomeLabels[outcome]}${session.id === anchorId ? " · this booking" : ""}`} />
          );
        })}
      </div>
      <ul className="client-legend">
        {(Object.keys(outcomeLabels) as SessionOutcome[]).filter(outcome => counts.get(outcome)).map(outcome => (
          <li key={outcome}><i data-outcome={outcome} /> {outcomeLabels[outcome]} {counts.get(outcome)}</li>
        ))}
      </ul>
    </div>
  );
}

/** The course of sessions: totals, a strip of every booking and the recent list. */
export function Course({ booking, sessions, notes, onOpenNote }: {
  booking: AppointmentDetail; sessions: ClientSession[] | null; notes: ClientNote[] | null; onOpenNote: (noteId: number) => void;
}) {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const [all, setAll] = useState(false);
  if (!sessions) {
    return <section className="client-panel"><h2><CalendarClock /> Sessions</h2><p className="client-muted">Session history unavailable.</p></section>;
  }

  const course = courseSummary(sessions, booking, now);
  const { counts } = course;
  const missed = [counts.noShow && plural(counts.noShow, "no-show"), counts.late && `${counts.late} late`].filter(Boolean);
  const newest = [...sessions].reverse();
  const anchorIndex = newest.findIndex(({ id }) => id === booking.id);
  // Keep this booking in view: start the short list a couple of bookings above it.
  const start = all ? 0 : Math.max(0, Math.min(anchorIndex - 2, newest.length - listedSessions));
  const listed = all ? newest : newest.slice(start, start + listedSessions);

  return (
    <section className="client-panel">
      <h2><CalendarClock /> Sessions</h2>
      <dl className="client-stats">
        <div><dt>Completed</dt><dd>{counts.completed}</dd>
          <small>{course.first ? `since ${shortDate(course.first.date)}` : "none yet"}</small></div>
        <div><dt>Attended</dt><dd>{course.attendance === null ? "–" : `${Math.round(course.attendance * 100)}%`}</dd>
          <small>{missed.length ? missed.join(" · ") : "nothing missed"}</small></div>
        <div><dt>Usual gap</dt><dd>{course.usualGap === null ? "–" : `${course.usualGap} days`}</dd>
          <small>recent sessions</small></div>
        <div><dt>Next</dt><dd>{course.next ? relativeDay(course.next.date, today) : "None"}</dd>
          <small>{course.next ? course.next.startAt : "nothing booked"}</small></div>
      </dl>
      {sessions.length > 0 && <SessionStrip sessions={sessions} anchorId={booking.id} now={now} />}
      {!sessions.length ? <p className="client-muted">No bookings found.</p> : (
        <ul className="client-sessions">
          {listed.map(session => {
            const outcome = sessionOutcome(session, now);
            const label = sessionStatus(session, now).label ?? outcomeLabels[outcome];
            const note = notes && sessionNote(notes, session.id);
            return (
              <li key={session.id} data-anchor={session.id === booking.id || undefined}>
                <span>{shortDate(session.date)}</span>
                <span>{session.startAt}</span>
                <span className="client-status" data-state={label}>{label}</span>
                {note ? (
                  <button type="button" title={`Read ${note.status === "Draft" ? "draft " : ""}note`} aria-label="Read note"
                    data-draft={note.status === "Draft" || undefined} onClick={() => onOpenNote(note.id)}><FileText size={15} /></button>
                ) : <span />}
                {(session.id === booking.id || session.reason) && (
                  <small>{session.id === booking.id ? "This booking" : session.reason}</small>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {sessions.length > listedSessions && (
        <button type="button" className="client-text-button client-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${sessions.length}`}
        </button>
      )}
    </section>
  );
}

/** Profile details beyond the header, as recorded in Zanda. */
export function About({ client, profile }: { client: AppointmentClientDetail | null; profile: ClientProfile | null }) {
  const rows: [string, ReactNode][] = [];
  const add = (label: string, value: ReactNode) => { if (value) rows.push([label, value]); };
  add("Name", profile?.fullName);
  add("Preferred name", profile?.preferredName);
  add("Born", profile?.birthDate && formatDate(profile.birthDate, true));
  add("Gender identity", profile?.genderIdentity);
  add("Identity", profile?.identity);
  add("Occupation", profile?.occupation);
  for (const { label, number } of profile?.phones ?? []) add(`${label} phone`, number);
  add("Email", client?.email);
  add("Address", profile?.address);
  add("Time zone", client?.timeZone);
  add("Found us via", profile?.source);
  add("Classification", profile?.classifications.join(", "));
  add("Insurance", profile?.insurers.join(", "));
  for (const { name, value } of profile?.fields ?? []) add(name, value);
  add("Added", client?.since && formatDate(client.since, true));

  return (
    <section className="client-panel">
      <h2><UserRound /> About</h2>
      {!profile && <p className="client-muted">More profile details unavailable.</p>}
      {rows.length > 0 && (
        <dl className="client-about">
          {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      )}
    </section>
  );
}

function Invoice({ invoice, today }: { invoice: AppointmentInvoice | null; today: string }) {
  if (!invoice) return <p className="client-muted">A linked invoice is unavailable.</p>;
  if (invoice.status === "Deleted") return <p className="client-muted">Linked invoice deleted.</p>;
  const overdue = isOverdue(invoice, today);
  const link = invoice.number && zandaInvoiceUrl(invoice.number);
  return (
    <article className="client-invoice">
      <div>
        <strong>{link ? <a href={link} target="_blank" rel="noopener noreferrer">Invoice #{invoice.number} <ExternalLink size={12} /></a>
          : `Invoice${invoice.number ? ` #${invoice.number}` : ""}`}</strong>
        <span className="client-status" data-state={overdue ? "Overdue" : invoice.status}>
          {invoice.status}{overdue && " · Overdue"}
        </span>
      </div>
      <p>
        {formatCents(invoice.charges)} charged · {formatCents(invoice.paid)} paid
        {invoice.balance !== 0 && ` · ${formatCents(Math.abs(invoice.balance))} ${invoice.balance < 0 ? "credit" : "owing"}`}
      </p>
      <p className="client-muted">{[
        invoice.items.join(", "), invoice.payer && `Payable by ${invoice.payer}`, invoice.due && `Due ${shortDate(invoice.due)}`,
        invoice.emailed ? `Emailed ${shortDate(invoice.emailed)}` : "Not emailed",
      ].filter(Boolean).join(" · ")}</p>
    </article>
  );
}

/** This booking's invoices, then everything the client still owes. */
export function Billing({ booking, unpaid }: { booking: AppointmentDetail; unpaid: ClientFile["unpaid"] }) {
  const today = getPerthDateKey(new Date(useNow()));
  const group = booking.clients.length > 1;
  const total = unpaid?.reduce((sum, invoice) => sum + invoice.balance, 0) ?? 0;

  return (
    <section className="client-panel">
      <h2><Receipt /> Billing</h2>
      <h3 className="client-subhead">{group ? "Group booking" : "This booking"}</h3>
      {!booking.invoices ? <p className="client-muted">Invoice details unavailable.</p>
        : !booking.invoices.length ? <p className="client-muted">No invoice linked.</p>
        : booking.invoices.map((invoice, i) => <Invoice key={i} invoice={invoice} today={today} />)}
      <h3 className="client-subhead">Unpaid{unpaid && unpaid.length > 0 && <span>{formatCents(total)}</span>}</h3>
      {!unpaid ? <p className="client-muted">Unpaid invoices unavailable.</p>
        : !unpaid.length ? <p className="client-muted">Nothing owing.</p>
        : (
          <ul className="client-unpaid">
            {unpaid.map((invoice, i) => {
              const link = invoice.number && zandaInvoiceUrl(invoice.number);
              const label = invoice.number ? `#${invoice.number}` : "No number";
              return (
                <li key={i}>
                  {link ? <a href={link} target="_blank" rel="noopener noreferrer">{label}</a> : <span>{label}</span>}
                  <span>{invoice.date ? shortDate(invoice.date) : "No date"}</span>
                  <strong>{formatCents(invoice.balance)}</strong>
                  <span className="client-chips">
                    {invoice.appointmentId === booking.id && <span>This booking</span>}
                    {isOverdue(invoice, today) && <span className="client-status" data-state="Overdue">Overdue</span>}
                    {!invoice.emailed && <span className="client-status" data-state="Not emailed">Not emailed</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
