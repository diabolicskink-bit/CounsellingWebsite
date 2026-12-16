import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import type { AppointmentDetail } from "../../server/zanda/client";
import { formatDate } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";

const currency = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

function localStart({ date, startAt }: AppointmentDetail, timeZone: string) {
  try {
    const start = new Date(`${date}T${startAt}:00+08:00`);
    return start.toLocaleString("en-AU", {
      timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return "Local time unavailable";
  }
}

function Billing({ invoices }: Pick<AppointmentDetail, "invoices">) {
  if (!invoices) return <p>Billing information unavailable.</p>;
  if (!invoices.length) return <p>No invoices linked to this appointment.</p>;
  return invoices.map((invoice, index) => {
    if (!invoice) return <p key={index}>Couldn’t load a linked invoice.</p>;
    if (invoice.status === "Deleted") return <p key={index}>Linked invoice deleted.</p>;
    const overdue = invoice.balance > 0 && invoice.due && invoice.due < getPerthDateKey();
    return (
      <article key={index}>
        <h3>Invoice{invoice.number && ` #${invoice.number}`} · {invoice.status}{overdue && " · Overdue"}</h3>
        <p>
          Charged {currency.format(invoice.charges / 100)} · Paid {currency.format(invoice.paid / 100)} · {" "}
          <strong>{invoice.balance < 0 ? "Credit" : "Balance"} {currency.format(Math.abs(invoice.balance) / 100)}</strong>
        </p>
        {invoice.items.length > 0 && <p>{invoice.items.join(", ")}</p>}
        {invoice.payer && <p>Payable by {invoice.payer}</p>}
        <p>{[
          invoice.issued && `Issued ${formatDate(invoice.issued, true)}`,
          invoice.emailed && `Emailed ${formatDate(invoice.emailed, true)}`,
          invoice.due && `Due ${formatDate(invoice.due, true)}`,
        ].filter(Boolean).join(" · ")}</p>
      </article>
    );
  });
}

function Details({ appointment }: { appointment: AppointmentDetail }) {
  const { date, startAt, endAt, clients, reminder } = appointment;
  return (
    <>
      <section>
        <h2>{formatDate(date)}</h2>
        <p><strong>{startAt}–{endAt} Perth time</strong> · {appointment.attendanceState}</p>
        <p>{[appointment.flag, appointment.group, appointment.recurring && "Recurring appointment"].filter(Boolean).join(" · ")}</p>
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
            <p>{[client.clientType, client.status, client.since && `Client since ${formatDate(client.since, true)}`].filter(Boolean).join(" · ")}</p>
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

function AppointmentView({ id }: { id: string }) {
  const [appointment, setAppointment] = useState<AppointmentDetail | null>();
  const status = appointment === undefined ? "loading" : appointment ? "ready" : "error";

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    async function load() {
      try {
        if (!/^[1-9]\d{0,9}$/.test(id)) throw new Error();
        const response = await fetch(`/api/analytics/appointments?id=${id}`, {
          signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (body?.appointment?.id !== Number(id)) throw new Error();
        if (!controller.signal.aborted) setAppointment(body.appointment);
      } catch {
        if (!controller.signal.aborted) setAppointment(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, status]);

  return (
    <AnalyticsShell detailTitle="Appointment" status={status} onRefresh={() => setAppointment(undefined)}>
      <div className="appointment-detail">
        <Link className="appointment-link" to={privateRoutePaths.analyticsOverview}>← Back to Overview</Link>
        <h1>Appointment</h1>
        {status === "loading" && <p>Loading appointment…</p>}
        {status === "error" && <p>Couldn’t load this appointment from Zanda.</p>}
        {appointment && <Details appointment={appointment} />}
      </div>
    </AnalyticsShell>
  );
}

export default function AppointmentPage() {
  useDocumentMetadata("Appointment | Vive Analytics", "Private appointment details.", "noindex, nofollow");
  const [params] = useSearchParams();
  const id = params.get("id") ?? "";
  return <AppointmentView key={id} id={id} />;
}
