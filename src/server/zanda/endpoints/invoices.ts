import { isBillingCursor, isRecord, isZandaId } from "../../../shared/zanda/validation.ts";
import { zandaFailure } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import {
  cents, dateOf, dayRange, linkedId, nameOf, optionalNumberOrText, optionalString, text, toZandaDateTime, zandaTimestamp,
} from "../values.ts";

export type ListInvoicesRequest = { unpaidOnly: boolean; cursor?: string };
export type ClientInvoicesRequest = { clientId: number };

type RawInvoice = {
  id?: number | string | null;
  isActive: boolean;
  totalCharges?: number | string | null;
  totalPayments?: number | string | null;
  invoiceNumber?: number | string | null;
  emailedAt?: string | null;
  invoiceDate?: string | null;
  invoiceDueDate?: string | null;
  payableBy?: string | null;
  providedTo?: unknown;
  appointment?: unknown;
  invoiceItems?: unknown;
};
type RawAppointmentLink = { id?: unknown; appointmentStart?: unknown };

function isInvoice(row: Record<string, unknown>): row is RawInvoice {
  return typeof row.isActive === "boolean"
    && [row.id, row.totalCharges, row.totalPayments, row.invoiceNumber].every(optionalNumberOrText)
    && [row.emailedAt, row.invoiceDate, row.invoiceDueDate, row.payableBy].every(optionalString);
}

/** The number staff see in Zanda, which the API gives as a number or as text. */
function invoiceNumber(invoice: RawInvoice) {
  return typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : text(invoice.invoiceNumber);
}

/** Whole cents, or null when either total is unreadable. A negative balance is a credit. */
function invoiceTotals(invoice: RawInvoice) {
  const charges = cents(invoice.totalCharges);
  const paid = cents(invoice.totalPayments);
  if (charges === null || paid === null) return null;
  const balance = charges - paid;
  return Number.isSafeInteger(balance) ? { charges, paid, balance } : null;
}

/** Whether every active invoice field the integration reads is usable. Unusable responses are not cached. */
function isReadableInvoice(invoice: RawInvoice) {
  if (invoice.appointment != null && linkedId(invoice.appointment) === null) return false;
  return !invoice.isActive || (invoiceTotals(invoice) !== null
    && [invoice.emailedAt, invoice.invoiceDate, invoice.invoiceDueDate].every(value => value == null || dateOf(value) !== null));
}

function normalise(row: RawInvoice) {
  const appointment: RawAppointmentLink | null = isRecord(row.appointment) ? row.appointment : null;
  const start = zandaTimestamp(appointment?.appointmentStart);
  const emailed = dateOf(row.emailedAt);
  const due = dateOf(row.invoiceDueDate);
  return {
    id: linkedId(row),
    active: row.isActive,
    number: invoiceNumber(row),
    totals: invoiceTotals(row),
    clientId: linkedId(row.providedTo),
    client: nameOf(row.providedTo),
    payer: text(row.payableBy),
    issued: dateOf(row.invoiceDate),
    due,
    invalidDueDate: row.invoiceDueDate != null && !due,
    emailed,
    invalidEmailDate: row.emailedAt != null && !emailed,
    items: Array.isArray(row.invoiceItems) ? row.invoiceItems.map(nameOf).filter(item => item !== null) : [],
    hasAppointment: row.appointment != null,
    appointmentId: linkedId(appointment),
    start,
    localStart: start === null ? null : toZandaDateTime(start),
  };
}

export type Invoice = ReturnType<typeof normalise>;

export function createInvoices(transport: ZandaTransport) {
  const path = "invoices";
  const invoice = transport.record({
    path, accepts: isInvoice, normalise,
    cache: { ttlSeconds: 30, maxEntries: 64 }, reusable: isReadableInvoice,
  });
  const page = transport.collection({
    path, accepts: isInvoice, normalise,
    cache: { ttlSeconds: 60, maxEntries: 4 },
    reusable: (row, query) => {
      const client = query.get("clientId");
      if (query.has("invoiceDateFrom") && linkedId(row) === null) return false;
      return isReadableInvoice(row) && invoiceNumber(row) !== null
        && (client === null || (linkedId(row) !== null && linkedId(row.providedTo) === Number(client)));
    },
  });

  return (context: ReadContext) => ({
    getMany: (ids: readonly (number | null)[]) => invoice.getMany(context, ids),

    /** Zanda filters by issue date, which can differ from the session date. */
    async issuedDuring(range: DateRange) {
      const dates = dayRange(range);
      if (!dates) return zandaFailure("rejected");
      const filters = {
        isActive: "true", sort: "id:desc",
        invoiceDateFrom: dates.dateFrom, invoiceDateTo: dates.dateTo,
      };
      return listPages(cursor => page(context, filters, cursor));
    },

    /** Practice billing can resume a scan with the cursor from the previous batch. */
    async list({ unpaidOnly, cursor }: ListInvoicesRequest) {
      if (typeof unpaidOnly !== "boolean") return zandaFailure("rejected");
      const filters = { isActive: "true", sort: "id:desc", ...(unpaidOnly ? { isPaid: "false" } : {}) };
      return listPages(next => page(context, filters, next), { cursor, maxPages: 5, acceptsCursor: isBillingCursor });
    },

    /** The client file must have the entire unpaid list, capped at one page. */
    async unpaidForClient({ clientId }: ClientInvoicesRequest) {
      if (!isZandaId(clientId)) return zandaFailure("rejected");
      const result = await page(context, { clientId: String(clientId), isActive: "true", isPaid: "false" });
      if (result.type === "failed") return result;
      if (result.hasNextPage) return zandaFailure("page_limit");
      return { type: "loaded" as const, records: result.records };
    },
  });
}
