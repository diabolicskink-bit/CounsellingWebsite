import type { InvoiceTotals } from "../../../shared/zanda/billing.ts";
import type { SessionType } from "../../../shared/zanda/practiceReport.ts";
import { isZandaId } from "../../../shared/zanda/validation.ts";
import { soleClientId, type Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { DateRange } from "../models.ts";

const maxDirectReads = 12;
/** Keep the verified part of the report before the 30-second browser deadline. */
export const invoiceDeadlineMs = 25_000;

/**
 * Scan each issue-date window for the invoices linked to these bookings, then look up a few
 * unmatched IDs directly to catch invoices issued outside the windows.
 */
export async function readReportInvoices(
  zanda: ZandaResources, windows: DateRange[], bookings: Appointment[], deadline = Infinity,
): Promise<Map<number, Invoice>> {
  const invoices = new Map<number, Invoice>();
  const unmatched = new Set(bookings.flatMap(booking => booking.invoiceIds ?? []).filter(isZandaId));
  if (!unmatched.size || Date.now() >= deadline) return invoices;

  // Keep confirmed deletions distinct from missing or unreadable financial records.
  function keep(id: number, invoice: Invoice) {
    if (!invoice.active || invoice.totals) invoices.set(id, invoice);
  }

  async function scan() {
    const complete = await Promise.all(windows.map(async dates => {
      const issued = await zanda.invoices.issuedDuring(dates);
      if (issued.type === "failed") return false;
      for (const invoice of issued.records) {
        if (invoice.id !== null && unmatched.delete(invoice.id)) keep(invoice.id, invoice);
      }
      return true;
    }));
    if (unmatched.size && complete.every(Boolean) && Date.now() < deadline) {
      const linked = await zanda.invoices.getMany([...unmatched].slice(0, maxDirectReads));
      for (const [id, invoice] of linked) keep(id, invoice);
    }
  }

  if (!Number.isFinite(deadline)) {
    await scan();
    return invoices;
  }
  // Preserve the attendance report even when a slow invoice scan exceeds its share of the browser deadline.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<void>(resolve => { timer = setTimeout(resolve, deadline - Date.now()); });
    await Promise.race([scan(), timeout]);
    return new Map(invoices);
  } finally {
    clearTimeout(timer);
  }
}

/** A conflicting description stays unclassified. Only a missing signal permits a profile fallback. */
export function sessionType(labels: string[]): SessionType | null {
  const individual = labels.some(label => /\bindividuals?\b/i.test(label));
  const couples = labels.some(label => /\bcouples?\b/i.test(label));
  if (individual && couples) return "other";
  return individual ? "individual" : couples ? "couples" : null;
}

/** A duplicate link on one booking counts once. A shared invoice needs a matching backlink. */
export function sessionInvoices(bookings: Appointment[], invoices: Map<number, Invoice>) {
  const shared = new Set<number>();
  const seen = new Set<number>();
  for (const booking of bookings) {
    for (const id of new Set(booking.invoiceIds)) {
      if (id === null) continue;
      if (seen.has(id)) shared.add(id);
      seen.add(id);
    }
  }
  return bookings.map(booking => {
    const linked: InvoiceTotals[] = [];
    const labels: string[] = [];
    let unchecked = booking.invoiceIds === null;
    for (const id of new Set(booking.invoiceIds)) {
      const invoice = id === null ? undefined : invoices.get(id);
      if (invoice && !invoice.active) continue;
      if (!invoice?.totals || id === null || ((invoice.hasAppointment || shared.has(id))
        && (!booking.id || invoice.appointmentId !== booking.id))) {
        unchecked = true;
        continue;
      }
      linked.push(invoice.totals);
      labels.push(...invoice.items);
    }
    return { booking, linked, unchecked, type: sessionType(labels), client: soleClientId(booking) };
  });
}
