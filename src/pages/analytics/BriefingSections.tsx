import { CalendarClock, Check, ChevronDown, ClipboardList, Copy, FileText, Globe2, Mail, Phone, Receipt, UserRound } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import {
  briefingHistoryLimit,
  type AppointmentBriefing,
  type AppointmentClientDetail,
  type AppointmentDetail,
  type AppointmentSchedule,
  type SessionNote,
} from "../../contracts/appointmentContract";
import { isOverdue, type AppointmentInvoice } from "../../contracts/billingContract";
import { formatCents, formatDate } from "./analyticsFormatters";
import { formatNoteSections } from "./briefingNote";
import { clientSessionTime, daysBetweenSessions, sessionStatus } from "./briefingTime";
import useNow from "./useNow";

const shortDate = (date: string) => formatDate(date, true);

function Note({ note }: { note: SessionNote }) {
  const [original, setOriginal] = useState(false);
  const sections = formatNoteSections(note.sections);
  const hasInferredBreaks = sections.some(section => section.fields.some(field => field.paragraphs));

  return (
    <details className="brief-note" open>
      <summary>
        <FileText size={17} />
        <strong>{note.name}</strong>
        <span className="brief-status" data-state={note.status}>{note.status}</span>
        <ChevronDown size={17} />
      </summary>
      <div className="brief-note-meta">
        {note.author && <p className="brief-muted">By {note.author}</p>}
        {hasInferredBreaks && (
          <button type="button" onClick={() => setOriginal(!original)}>
            {original ? "Show formatted text" : "Show original text"}
          </button>
        )}
      </div>
      {!sections.length && <p className="brief-muted">This note has no readable text.</p>}
      {sections.map((section, i) => (
        <div className="brief-section" key={i}>
          {section.label && <h3>{section.label}</h3>}
          {section.fields.map((field, j) => (
            <div key={j}>
              {field.label && field.label !== section.label && <h4>{field.label}</h4>}
              {original || !field.paragraphs ? <p>{field.text}</p> : field.paragraphs.map((paragraph, index) => (
                <Fragment key={index}>
                  {paragraph.heading && <h4 className="brief-note-subheading">{paragraph.heading}</h4>}
                  <p>{paragraph.text}</p>
                </Fragment>
              ))}
            </div>
          ))}
        </div>
      ))}
    </details>
  );
}

export function PreviousSession({ history, date }: Pick<AppointmentBriefing, "history"> & { date: string }) {
  const previous = history?.previous;
  return (
    <section className="brief-panel brief-previous">
      <h2><FileText /> Previous session</h2>
      {!history ? <p className="brief-muted">Session history unavailable.</p> : !previous ? (
        <p className="brief-muted">No completed session found in the last {briefingHistoryLimit} appointments checked.</p>
      ) : (
        <>
          <div className="brief-last">
            <div><strong>{formatDate(previous.date)}</strong>
              <p>{previous.startAt}–{previous.endAt}{previous.flag && ` · ${previous.flag}`}</p>
            </div>
            <span>{daysBetweenSessions(previous.date, date)}</span>
          </div>
          {previous.note === "unavailable" ? <p className="brief-muted">Couldn’t verify or load the previous note.</p>
            : previous.note ? <Note note={previous.note} />
            : <p className="brief-muted">No clinical note linked to that session.</p>}
        </>
      )}
    </section>
  );
}

function VisitRow({ visit, now }: { visit: AppointmentSchedule; now: number }) {
  const status = sessionStatus(visit, now).label;
  return (
    <li className="brief-visit">
      <span>{shortDate(visit.date)}</span>
      <span>{visit.startAt}</span>
      <span>{visit.flag}</span>
      {status ? <span className="brief-status" data-state={status}>{status}</span> : <span />}
    </li>
  );
}

export function Attendance({ briefing, date }: { briefing: AppointmentBriefing; date: string }) {
  const { upcoming, history } = briefing;
  const now = useNow();
  return (
    <section className="brief-panel">
      <h2><CalendarClock /> Appointments</h2>
      <h3 className="brief-subhead">After this session</h3>
      {!upcoming ? <p className="brief-muted">Follow-up bookings unavailable.</p>
        : !upcoming.length ? <p className="brief-muted">No follow-up booking found.</p>
        : <ul>{upcoming.map((visit, i) => <VisitRow key={i} visit={visit} now={now} />)}</ul>}
      {upcoming?.[0] && <p className="brief-muted">Next booking · {daysBetweenSessions(date, upcoming[0].date)}</p>}
      <h3 className="brief-subhead">Recent attendance</h3>
      {!history ? <p className="brief-muted">Attendance unavailable.</p>
        : !history.recent.length ? <p className="brief-muted">No earlier appointments found.</p>
        : <ul>{history.recent.map((visit, i) => <VisitRow key={i} visit={visit} now={now} />)}</ul>}
    </section>
  );
}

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
    <div className="brief-contact">
      {type === "phone" ? <Phone size={16} /> : <Mail size={16} />}
      <span>{value}</span>
      <button type="button" title={`Copy ${type}`} aria-label={`Copy ${type}`} onClick={copy}>
        {result === "copied" ? <Check size={16} /> : result === "failed" ? "Select to copy" : <Copy size={15} />}
      </button>
    </div>
  );
}

export function ClientContact({ client, booking }: { client: AppointmentClientDetail; booking: AppointmentDetail }) {
  return (
    <section className="brief-panel">
      <h2><UserRound /> Client details</h2>
      <div className="brief-local">
        <Globe2 size={18} />
        <div>
          <strong>{client.timeZone ? clientSessionTime(booking, client.timeZone) : "Time zone not recorded"}</strong>
          {client.timeZone && <p>Client time · {client.timeZone}</p>}
        </div>
      </div>
      {client.phone && <ContactValue type="phone" value={client.phone} />}
      {client.email && <ContactValue type="email" value={client.email} />}
      {(!client.phone || !client.email) && <p className="brief-muted">
        {!client.phone && !client.email ? "No phone or email recorded" : !client.phone ? "No phone recorded" : "No email recorded"}
      </p>}
      {client.since && <p className="brief-muted">Client since {shortDate(client.since)}</p>}
    </section>
  );
}

function Invoice({ invoice }: { invoice: AppointmentInvoice | null }) {
  if (!invoice) return <p className="brief-muted">A linked invoice is unavailable.</p>;
  if (invoice.status === "Deleted") return <p className="brief-muted">Linked invoice deleted.</p>;
  const overdue = isOverdue(invoice, getPerthDateKey());
  return (
    <article className="brief-invoice">
      <div className="brief-pair">
        <strong>Invoice{invoice.number && ` #${invoice.number}`}</strong>
        <span className="brief-status" data-state={overdue ? "Overdue" : invoice.status}>
          {invoice.status}{overdue && " · Overdue"}
        </span>
      </div>
      {invoice.items.length > 0 && <p>{invoice.items.join(", ")}</p>}
      <dl>
        <div><dt>Charged</dt><dd>{formatCents(invoice.charges)}</dd></div>
        <div><dt>Paid</dt><dd>{formatCents(invoice.paid)}</dd></div>
        <div><dt>{invoice.balance < 0 ? "Credit" : "Balance"}</dt><dd>{formatCents(Math.abs(invoice.balance))}</dd></div>
      </dl>
      {invoice.payer && <p>Payable by {invoice.payer}</p>}
      {invoice.due && <p>Due {shortDate(invoice.due)}</p>}
      {(invoice.issued || invoice.emailed) && <p className="brief-muted">
        {[invoice.issued && `Issued ${shortDate(invoice.issued)}`, invoice.emailed && `Emailed ${shortDate(invoice.emailed)}`].filter(Boolean).join(" · ")}
      </p>}
    </article>
  );
}

export function Billing({ invoices, overdue, group }: {
  invoices: AppointmentDetail["invoices"];
  overdue: AppointmentBriefing["otherOverdue"] | undefined;
  group: boolean;
}) {
  return (
    <section className="brief-panel">
      <h2><Receipt /> {group ? "Group booking billing" : "Billing"}</h2>
      {!invoices ? <p className="brief-muted">Billing information unavailable.</p>
        : invoices.length ? invoices.map((invoice, i) => <Invoice key={i} invoice={invoice} />)
        : <p className="brief-muted">No invoice linked to this booking.</p>}
      {overdue === null ? <p className="brief-muted">Other overdue invoices unavailable.</p>
        : overdue && overdue.count > 0 && (
          <p className="brief-warning">{overdue.count} other overdue {overdue.count === 1 ? "invoice" : "invoices"} for this client · {formatCents(overdue.balance)}</p>
        )}
    </section>
  );
}

export function Forms({ forms }: Pick<AppointmentBriefing, "forms">) {
  return (
    <section className="brief-panel">
      <h2><ClipboardList /> Recent forms</h2>
      {!forms ? <p className="brief-muted">Forms unavailable.</p> : !forms.length ? <p className="brief-muted">No forms found.</p>
        : <ul>{forms.map((form, i) => (
          <li key={i}>
            <div className="brief-pair">
              <strong>{form.name}</strong>
              <span className="brief-status" data-state={form.status}>{form.status}</span>
            </div>
            <p className="brief-muted">{[
              form.date && shortDate(form.date),
              form.expiry && `${form.expiry < getPerthDateKey() ? "Expired" : "Expires"} ${shortDate(form.expiry)}`,
            ].filter(Boolean).join(" · ")}</p>
          </li>
        ))}</ul>}
    </section>
  );
}
