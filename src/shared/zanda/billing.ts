import { isDateKey } from "../dates.ts";
import {
  isAppointmentTime, isBillingCursor, isCount, isNullableDate, isNullableId, isNullableString, isRecord,
} from "./validation.ts";

/** Whole cents. A negative balance is a credit. */
export type InvoiceTotals = { charges: number; paid: number; balance: number };

export function isInvoiceTotals(row: unknown): row is InvoiceTotals {
  if (!isRecord(row)) return false;
  const { charges, paid, balance } = row;
  return typeof charges === "number" && typeof paid === "number"
    && [charges, paid, balance].every(Number.isSafeInteger) && balance === charges - paid;
}

export function invoiceStatus({ charges, paid, balance }: InvoiceTotals) {
  if (balance < 0) return "Credit";
  if (balance === 0) return charges === 0 ? "No charge" : "Paid";
  return paid > 0 ? "Part paid" : "Unpaid";
}

export type BillingRequest = { cursor?: string };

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
  return isNullableString(row.payer) && isNullableDate(row.emailed) && isNullableDate(row.due) && isInvoiceTotals(row);
}

export function isAppointmentInvoice(row: unknown): row is AppointmentInvoice {
  if (!isRecord(row)) return false;
  return row.status === "Deleted" || (hasInvoiceDetails(row) && row.status === invoiceStatus(row)
    && isNullableString(row.number) && isNullableDate(row.issued)
    && Array.isArray(row.items) && row.items.every(item => typeof item === "string"));
}

/** One practice invoice for a past appointment. All amounts are whole cents. */
export type BillingInvoice = InvoiceDetails & {
  number: string;
  /** The balance is known but the supplied deadline wasn't a date. */
  invalidDueDate?: true;
  client: string | null;
  appointmentId: number | null;
  date: string;
  startAt: string;
};

export type BillingBatch = {
  invoices: BillingInvoice[];
  scanned: number;
  unverified: number;
  nextCursor: string | null;
};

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
    && typeof row.number === "string" && row.number.trim().length > 0 && isNullableString(row.client)
    && isDateKey(row.date) && isCount(row.balance) && row.balance > 0)) return;
  if (new Set(unsent.map(row => row.number)).size !== unsent.length) return;
  // Each remaining unpaid invoice must account for at least one cent.
  const sentCount = count - unsent.length;
  const sentBalance = balance - unsent.reduce((total, row) => total + row.balance, 0);
  if (sentCount === 0 ? sentBalance !== 0 : sentBalance < sentCount) return;
  return { balance, count, overdue, unsent, incomplete };
}

function isBillingInvoice(row: unknown): row is BillingInvoice {
  return isRecord(row) && hasInvoiceDetails(row) && typeof row.number === "string" && row.number.trim().length > 0
    && (row.invalidDueDate === undefined || (row.invalidDueDate === true && row.due === null))
    && (row.balance > 0 || row.emailed === null)
    && isNullableString(row.client) && isNullableId(row.appointmentId)
    && isDateKey(row.date) && isAppointmentTime(row.startAt);
}

export function readBillingBatch(body: unknown): BillingBatch | undefined {
  if (!isRecord(body)) return;
  const { invoices, nextCursor, scanned, unverified } = body;
  if (!Array.isArray(invoices) || !invoices.every(isBillingInvoice)
    || !(nextCursor === null || isBillingCursor(nextCursor))
    || !isCount(scanned) || !isCount(unverified) || scanned < invoices.length + unverified) return;
  return { invoices, nextCursor, scanned, unverified };
}

export function isOverdue(invoice: Pick<BillingInvoice, "balance" | "due">, today: string) {
  return invoice.balance > 0 && invoice.due !== null && invoice.due < today;
}

export function newestInvoiceFirst(a: BillingInvoice, b: BillingInvoice) {
  return b.date.localeCompare(a.date) || b.startAt.localeCompare(a.startAt);
}
