import { isAnalyticsDateKey } from "./analyticsContract.ts";
import { isAppointmentTime, isCount, isNullableString, isRecord, isZandaId } from "./zandaContract.ts";

/** Whole cents. A negative balance is a credit. */
export type InvoiceTotals = { charges: number; paid: number; balance: number };

export function invoiceStatus({ charges, paid, balance }: InvoiceTotals) {
  if (balance < 0) return "Credit";
  if (balance === 0) return charges === 0 ? "No charge" : "Paid";
  return paid > 0 ? "Part paid" : "Unpaid";
}

type InvoiceDetails = InvoiceTotals & {
  payer: string | null;
  emailed: string | null;
  due: string | null;
};

export type AppointmentInvoice =
  | { status: "Deleted" }
  | (InvoiceDetails & {
      status: ReturnType<typeof invoiceStatus>;
      number: string | null;
      issued: string | null;
      items: string[];
    });

function hasInvoiceDetails(row: Record<string, unknown>): row is Record<string, unknown> & InvoiceDetails {
  const { charges, paid, balance, payer, emailed, due } = row;
  return typeof charges === "number" && typeof paid === "number"
    && [charges, paid, balance].every(Number.isSafeInteger) && balance === charges - paid
    && isNullableString(payer) && (emailed === null || isAnalyticsDateKey(emailed))
    && (due === null || isAnalyticsDateKey(due));
}

export function isAppointmentInvoice(row: unknown): row is AppointmentInvoice {
  if (!isRecord(row)) return false;
  return row.status === "Deleted" || (hasInvoiceDetails(row) && row.status === invoiceStatus(row)
    && isNullableString(row.number) && (row.issued === null || isAnalyticsDateKey(row.issued))
    && Array.isArray(row.items) && row.items.every(item => typeof item === "string"));
}

export function isOverdue(invoice: Pick<InvoiceDetails, "balance" | "due">, today: string) {
  return invoice.balance > 0 && invoice.due !== null && invoice.due < today;
}

/** One practice invoice for a past appointment. All amounts are whole cents. */
export type BillingInvoice = InvoiceDetails & {
  number: string;
  client: string | null;
  appointmentId: number | null;
  date: string;
  startAt: string;
};

export function newestInvoiceFirst(a: BillingInvoice, b: BillingInvoice) {
  return b.date.localeCompare(a.date) || b.startAt.localeCompare(a.startAt);
}

export type BillingBatch = {
  invoices: BillingInvoice[];
  scanned: number;
  unverified: number;
  nextCursor: string | null;
};

/** The staff editor uses the displayed invoice number. */
export function zandaInvoiceUrl(number: string) {
  return /^\d+$/.test(number) ? `https://my.zandahealth.com/Invoice/Edit/${number}` : null;
}

export type OutstandingSummary = {
  balance: number;
  count: number;
  overdue: number;
  unsent: Pick<BillingInvoice, "number" | "client" | "date" | "balance">[];
  incomplete: boolean;
};

export function readOutstanding(body: unknown): OutstandingSummary | undefined {
  if (!isRecord(body)) return;
  const { balance, count, overdue, unsent, incomplete } = body;
  if (!isCount(balance) || !isCount(count) || !isCount(overdue) || overdue > count || typeof incomplete !== "boolean") return;
  if (!Array.isArray(unsent) || unsent.length > count || !unsent.every(row => isRecord(row)
    && typeof row.number === "string" && isNullableString(row.client)
    && isAnalyticsDateKey(row.date) && isCount(row.balance) && row.balance > 0)) return;
  return { balance, count, overdue, unsent, incomplete };
}

export function isBillingCursor(value: unknown): value is string {
  return typeof value === "string" && /^[!-~]{1,4096}$/.test(value);
}

function isBillingInvoice(row: unknown): row is BillingInvoice {
  return isRecord(row) && hasInvoiceDetails(row) && typeof row.number === "string"
    && isNullableString(row.client) && (row.appointmentId === null || isZandaId(row.appointmentId))
    && isAnalyticsDateKey(row.date) && isAppointmentTime(row.startAt);
}

export function readBillingBatch(body: unknown): BillingBatch | undefined {
  if (!isRecord(body)) return;
  const { invoices, nextCursor, scanned, unverified } = body;
  if (!Array.isArray(invoices) || !invoices.every(isBillingInvoice)
    || !(nextCursor === null || isBillingCursor(nextCursor))
    || !isCount(scanned) || !isCount(unverified) || scanned < invoices.length + unverified) return;
  return { invoices, nextCursor, scanned, unverified };
}
