import { isAnalyticsDateKey } from "./analyticsContract.ts";

export const billingCursorHeader = "x-billing-cursor";

/** One practice invoice for a past appointment. All amounts are whole cents. */
export type BillingInvoice = {
  number: string;
  client: string | null;
  payer: string | null;
  appointmentId: number | null;
  date: string;
  startAt: string;
  emailed: string | null;
  due: string | null;
  charges: number;
  paid: number;
  balance: number;
};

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
  if (typeof balance !== "number" || typeof count !== "number" || typeof overdue !== "number"
    || ![balance, count, overdue].every(Number.isSafeInteger) || balance < 0 || count < 0
    || overdue < 0 || overdue > count || typeof incomplete !== "boolean") return;
  if (!Array.isArray(unsent) || unsent.length > count || !unsent.every(row => isRecord(row)
    && typeof row.number === "string" && (row.client === null || typeof row.client === "string")
    && isAnalyticsDateKey(row.date) && typeof row.balance === "number" && Number.isSafeInteger(row.balance)
    && row.balance > 0)) return;
  return { balance, count, overdue, unsent, incomplete };
}

export function isBillingCursor(value: unknown): value is string {
  return typeof value === "string" && /^[!-~]{1,4096}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBillingInvoice(row: unknown): row is BillingInvoice {
  return isRecord(row) && typeof row.number === "string"
    && (row.client === null || typeof row.client === "string")
    && (row.payer === null || typeof row.payer === "string")
    && (row.appointmentId === null || Number.isSafeInteger(row.appointmentId))
    && isAnalyticsDateKey(row.date) && typeof row.startAt === "string"
    && (row.emailed === null || isAnalyticsDateKey(row.emailed))
    && (row.due === null || isAnalyticsDateKey(row.due))
    && typeof row.charges === "number" && typeof row.paid === "number"
    && [row.charges, row.paid, row.balance].every(Number.isSafeInteger)
    && row.balance === row.charges - row.paid;
}

export function readBillingBatch(body: unknown): BillingBatch | undefined {
  if (!isRecord(body)) return;
  const { invoices, nextCursor, scanned, unverified } = body;
  if (!Array.isArray(invoices) || !invoices.every(isBillingInvoice)
    || !(nextCursor === null || isBillingCursor(nextCursor))
    || typeof scanned !== "number" || !Number.isSafeInteger(scanned) || scanned < invoices.length
    || typeof unverified !== "number" || !Number.isSafeInteger(unverified) || unverified < 0) return;
  return { invoices, nextCursor, scanned, unverified };
}
