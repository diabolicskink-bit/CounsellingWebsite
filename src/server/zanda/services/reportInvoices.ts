import type { SessionType } from "../../../shared/zanda/practiceReport.ts";
import { isZandaId } from "../../../shared/zanda/validation.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { DateRange } from "../models.ts";

const maxDirectReads = 12;

/** Match by API ID across all windows before spending the shared out-of-range lookup allowance. */
export async function readReportInvoices(
  zanda: ZandaResources, range: DateRange | DateRange[], bookings: Appointment[], deadline = Infinity,
): Promise<Map<number, Invoice>> {
  const invoices = new Map<number, Invoice>();
  const missing = new Set(bookings.flatMap(booking => booking.invoiceIds ?? []).filter(isZandaId));
  if (!missing.size || Date.now() >= deadline) return invoices;

  // Keep confirmed deletions distinct from missing or unreadable financial records.
  function keep(id: number, invoice: Invoice) {
    if (!invoice.active || invoice.totals) invoices.set(id, invoice);
  }

  async function scan() {
    const ranges = Array.isArray(range) ? range : [range];
    const complete = await Promise.all(ranges.map(async dates => {
      const issued = await zanda.invoices.issuedDuring(dates);
      if (issued.type === "failed") return false;
      for (const invoice of issued.records) {
        if (invoice.id !== null && missing.delete(invoice.id)) keep(invoice.id, invoice);
      }
      return true;
    }));
    if (missing.size && complete.every(Boolean) && Date.now() < deadline) {
      const linked = await zanda.invoices.getMany([...missing].slice(0, maxDirectReads));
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

type InvoiceTotals = NonNullable<Invoice["totals"]>;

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
    const type = sessionType(labels);
    const client = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
    return { booking, linked, unchecked, type, client };
  });
}
