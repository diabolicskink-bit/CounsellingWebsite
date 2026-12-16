import { useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import {
  appointmentsApiPath,
  parseZandaId,
  readAppointmentDetail,
  type AppointmentDetail,
  type AppointmentInvoice,
} from "../../contracts/appointmentContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import useZandaResource, { explainZandaFailure } from "./useZandaResource";

// Western Australia does not observe daylight saving, so Perth times are always UTC+8.
const perthUtcOffset = "+08:00";
const currency = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

function formatCents(cents: number) {
  return currency.format(cents / 100);
}

function joinPresent(values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" · ");
}

function localStart({ date, startAt }: AppointmentDetail, timeZone: string) {
  try {
    return new Date(`${date}T${startAt}:00${perthUtcOffset}`).toLocaleString("en-AU", {
      timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    // Zanda's time zone name is not one this browser recognises.
    return "Local time unavailable";
  }
}

function Invoice({ invoice }: { invoice: AppointmentInvoice | null }) {
  if (!invoice) return <p>Couldn’t load a linked invoice.</p>;
  if (invoice.status === "Deleted") return <p>Linked invoice deleted.</p>;

  const overdue = invoice.balance > 0 && invoice.due !== null && invoice.due < getPerthDateKey();
  const dates = joinPresent([
    invoice.issued && `Issued ${formatDate(invoice.issued, true)}`,
    invoice.emailed && `Emailed ${formatDate(invoice.emailed, true)}`,
    invoice.due && `Due ${formatDate(invoice.due, true)}`,
  ]);
  return (
    <article>
      <h3>{joinPresent([invoice.number ? `Invoice #${invoice.number}` : "Invoice", invoice.status, overdue && "Overdue"])}</h3>
      <p>
        Charged {formatCents(invoice.charges)} · Paid {formatCents(invoice.paid)} · {" "}
        <strong>{invoice.balance < 0 ? "Credit" : "Balance"} {formatCents(Math.abs(invoice.balance))}</strong>
      </p>
      {invoice.items.length > 0 && <p>{invoice.items.join(", ")}</p>}
      {invoice.payer && <p>Payable by {invoice.payer}</p>}
      {dates && <p>{dates}</p>}
    </article>
  );
}

function Billing({ invoices }: Pick<AppointmentDetail, "invoices">) {
  if (!invoices) return <p>Billing information unavailable.</p>;
  if (!invoices.length) return <p>No invoices linked to this appointment.</p>;
  return <>{invoices.map((invoice, index) => <Invoice key={index} invoice={invoice} />)}</>;
}

function Details({ appointment }: { appointment: AppointmentDetail }) {
  const { date, startAt, endAt, attendanceState, clients, reminder } = appointment;
  const labels = joinPresent([appointment.flag, appointment.group, appointment.recurring && "Recurring appointment"]);
  return (
    <>
      <section>
        <h2>{formatDate(date)}</h2>
        <p><strong>{startAt}–{endAt} Perth time</strong> · {attendanceState}</p>
        {labels && <p>{labels}</p>}
        {appointment.practitioner && <p>Practitioner · {appointment.practitioner}</p>}
        {appointment.location && <p>Location · {appointment.location}</p>}
        {reminder !== null && <p>Reminder · {reminder ? "Scheduled" : "Not scheduled"}</p>}
      </section>
      <section>
        <h2>{clients.length === 1 ? "Client" : "Clients"}</h2>
        {!clients.length && <p>No clients linked to this appointment.</p>}
        {clients.map((client, index) => client ? (
          <article key={index}>
            <h3>{client.name ?? "Name unavailable"}</h3>
            <p>{joinPresent([client.clientType, client.status, client.since && `Client since ${formatDate(client.since, true)}`])}</p>
            {client.timeZone && <p>{client.timeZone} · {localStart(appointment, client.timeZone)}</p>}
            {client.phone && <p>{client.phone}</p>}
            {client.email && <p>{client.email}</p>}
          </article>
        ) : <p key={index}>Couldn’t load a client profile.</p>)}
      </section>
      <section>
        <h2>Billing</h2>
        <Billing invoices={appointment.invoices} />
      </section>
    </>
  );
}

export default function AppointmentPage() {
  useDocumentMetadata("Appointment | Vive Analytics", "Private appointment details.", "noindex, nofollow");
  const [params] = useSearchParams();
  const ids = params.getAll("id");
  const id = ids.length === 1 ? parseZandaId(ids[0]) : null;
  const readDetail = useCallback((body: unknown) => readAppointmentDetail(body, id), [id]);
  const { data: appointment, failure, retry, status } = useZandaResource(
    id === null ? null : `${appointmentsApiPath}?id=${id}`,
    readDetail,
  );

  return (
    <AnalyticsShell detailTitle="Appointment" status={status} onRefresh={id === null ? undefined : retry}>
      <div className="appointment-detail">
        <Link className="appointment-link" to={privateRoutePaths.analyticsOverview}>← Back to Overview</Link>
        <h1>Appointment</h1>
        {id === null && <p>This link doesn’t identify an appointment.</p>}
        {status === "loading" && <p>Loading appointment…</p>}
        {id !== null && status === "error" && (
          <p>Couldn’t load this appointment from Zanda. {explainZandaFailure(failure)}</p>
        )}
        {appointment && <Details appointment={appointment} />}
      </div>
    </AnalyticsShell>
  );
}
