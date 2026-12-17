import { isZandaId } from "../../../shared/zanda/validation.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Invoice } from "../endpoints/invoices.ts";
import type { DateRange } from "../models.ts";

const maxDirectReads = 12;

/** The report counts sessions by their appointment date. Match invoices by API ID across both periods. */
export async function readReportInvoices(
  zanda: ZandaResources, range: DateRange, bookings: Appointment[],
): Promise<Map<number, Invoice>> {
  const invoices = new Map<number, Invoice>();
  const missing = new Set(bookings.flatMap(booking => booking.invoiceIds ?? []).filter(isZandaId));
  if (!missing.size) return invoices;

  const issued = await zanda.invoices.issuedDuring(range);
  if (issued.type === "failed") return invoices;

  // Keep confirmed deletions distinct from missing or unreadable financial records.
  function keep(id: number, invoice: Invoice) {
    if (!invoice.active || invoice.totals) invoices.set(id, invoice);
  }

  for (const invoice of issued.records) {
    if (invoice.id !== null && missing.delete(invoice.id)) keep(invoice.id, invoice);
  }

  // Catch invoices issued outside the window without spending the entire practice request allowance.
  if (missing.size) {
    const linked = await zanda.invoices.getMany([...missing].slice(0, maxDirectReads));
    for (const [id, invoice] of linked) keep(id, invoice);
  }
  return invoices;
}
