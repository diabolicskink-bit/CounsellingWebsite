import { getPerthDateKey } from "../../../shared/dates.ts";
import {
  type BillingBatch,
  type BillingInvoice,
  type BillingRequest,
  type OutstandingSummary,
  isOverdue,
  newestInvoiceFirst,
} from "../../../shared/zanda/billing.ts";
import { sessionTimes } from "../../../shared/zanda/session.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";

const dayMs = 86_400_000;

type Candidate = Omit<BillingInvoice, "date" | "startAt">;

/** A single pass covers both queues, including paid invoices that have never been emailed. */
export async function loadBillingBatch(
  zanda: ZandaResources,
  { cursor, unpaidOnly = false }: BillingRequest & { unpaidOnly?: boolean },
): Promise<Result<{ batch: BillingBatch }>> {
  const now = Date.now();
  const result = await zanda.invoices.list({ unpaidOnly, cursor });
  if (result.type === "failed") return result;

  const batch: BillingBatch = {
    invoices: [], scanned: result.records.length, unverified: 0, nextCursor: result.nextCursor,
  };
  const pending: (Candidate & { appointmentId: number })[] = [];

  function add(invoice: Candidate, start: string) {
    batch.invoices.push({ ...invoice, date: start.slice(0, 10), startAt: start.slice(11, 16) });
  }

  for (const invoice of result.records) {
    if (!invoice.active || !invoice.hasAppointment) continue;
    const { start, localStart, totals, number, emailed, appointmentId, client, payer, due } = invoice;
    if (start !== null && start >= now) continue;
    if (!totals || !number || invoice.invalidEmailDate) {
      batch.unverified++;
      continue;
    }
    if (totals.balance <= 0 && (unpaidOnly || emailed)) continue;

    const row: Candidate = { number, client, payer, appointmentId, emailed, due, ...totals };
    if (invoice.invalidDueDate && totals.balance > 0) row.invalidDueDate = true;
    // A session starting within the past day could still be running.
    if (start !== null && start <= now - dayMs && localStart) add(row, localStart);
    else if (appointmentId) pending.push({ ...row, appointmentId });
    else batch.unverified++;
  }

  const sessions = await zanda.appointments.getMany(pending.map(row => row.appointmentId));
  for (const invoice of pending) {
    const session = sessions.get(invoice.appointmentId);
    if (!session?.id) batch.unverified++;
    else if (sessionTimes(session.fields).finish <= now) add(invoice, session.start);
  }
  return { type: "loaded", batch };
}

/** The balance and unsent invoices on Today share one bounded scan. */
export async function loadOutstanding(zanda: ZandaResources): Promise<Result<{ summary: OutstandingSummary }>> {
  const result = await loadBillingBatch(zanda, { unpaidOnly: true });
  if (result.type === "failed") return result;
  const { invoices, unverified, nextCursor } = result.batch;
  const today = getPerthDateKey();
  const unique = new Map(invoices.map(invoice => [invoice.number, invoice]));
  let balance = 0;
  let overdue = 0;
  let incomplete = unverified > 0 || nextCursor !== null;
  for (const invoice of unique.values()) {
    balance += invoice.balance;
    if (isOverdue(invoice, today)) overdue++;
    if (invoice.invalidDueDate) incomplete = true;
  }
  const unsent = [...unique.values()]
    .filter(invoice => !invoice.emailed)
    .sort(newestInvoiceFirst)
    .map(({ number, client, date, balance }) => ({ number, client, date, balance }));
  return {
    type: "loaded",
    summary: { balance, count: unique.size, overdue, unsent, incomplete },
  };
}
