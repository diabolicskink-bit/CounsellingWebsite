import { getPerthDateKey } from "../../contracts/analyticsContract.ts";
import { perthTimestamp, sessionTimes } from "../../contracts/appointmentContract.ts";
import { isBillingCursor, type BillingBatch, type BillingInvoice } from "../../contracts/billingContract.ts";
import type { Appointment } from "./contracts.ts";
import { invoiceNumber, invoiceTotals } from "./invoices.ts";
import { dateOf, isRecord, linkedId, nameOf, readSchedule, text, toZandaDateTime } from "./records.ts";
import { zandaFailure, type ZandaTransport } from "./transport.ts";

const pagesPerBatch = 5;
const invoicePageSize = 100;
const dayMs = 86_400_000;
const timestampPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/;
const offsetPattern = /(Z|[+-]\d\d:\d\d)$/;

/** The invoice's appointment start. Zanda includes an offset; a time without one is Perth time. */
function appointmentStart(value: unknown) {
  const timestamp = text(value);
  if (!timestamp || !dateOf(timestamp) || !timestampPattern.test(timestamp)) return null;
  const start = offsetPattern.test(timestamp) ? Date.parse(timestamp) : perthTimestamp(timestamp);
  return Number.isFinite(start) ? start : null;
}

function endedSession(record: Appointment, now: number) {
  const schedule = readSchedule(record);
  if (!schedule || !linkedId(record)) return null;
  return { start: schedule.start, ended: sessionTimes(schedule.fields).finish <= now };
}

type Candidate = Omit<BillingInvoice, "date" | "startAt">;

/** A single pass covers both queues, including paid invoices that have never been emailed. */
export async function loadBillingBatch(
  zanda: ZandaTransport,
  { cursor, unpaidOnly = false }: { cursor?: string; unpaidOnly?: boolean },
) {
  if (cursor !== undefined && !isBillingCursor(cursor)) return zandaFailure("rejected");
  const now = Date.now();
  const batch: BillingBatch = { invoices: [], scanned: 0, unverified: 0, nextCursor: null };
  const seen = new Set<string>();
  if (cursor) seen.add(cursor);
  const pending: (Candidate & { appointmentId: number })[] = [];

  function add(invoice: Candidate, start: string) {
    batch.invoices.push({ ...invoice, date: start.slice(0, 10), startAt: start.slice(11, 16) });
  }

  for (let pageNumber = 0; pageNumber < pagesPerBatch; pageNumber++) {
    const result = await zanda.getPage(zanda.endpoints.invoices, invoicePageSize, {
      cursor, filters: { isActive: "true", sort: "id:desc", ...(unpaidOnly ? { isPaid: "false" } : {}) },
    });
    if (result.type === "failed") return result;
    const { items, hasNextPage, nextCursor } = result.page;
    batch.scanned += items.length;

    for (const { data: invoice } of items) {
      if (!invoice.isActive || invoice.appointment == null) continue;
      if (!isRecord(invoice.appointment)) {
        batch.unverified++;
        continue;
      }
      const start = appointmentStart(invoice.appointment.appointmentStart);
      if (start !== null && start >= now) continue;

      const totals = invoiceTotals(invoice);
      const number = invoiceNumber(invoice);
      const emailed = dateOf(invoice.emailedAt);
      if (!totals || !number || (invoice.emailedAt != null && !emailed)) {
        batch.unverified++;
        continue;
      }
      if (totals.balance <= 0 && (unpaidOnly || emailed)) continue;

      const appointmentId = linkedId(invoice.appointment);
      const row = {
        number, client: nameOf(invoice.providedTo), payer: text(invoice.payableBy), appointmentId,
        emailed, due: dateOf(invoice.invoiceDueDate), ...totals,
      };
      // The invoice carries the start only. A session starting within the past day could still be running.
      if (start !== null && start <= now - dayMs) add(row, toZandaDateTime(start));
      else if (appointmentId) pending.push({ ...row, appointmentId });
      else batch.unverified++;
    }

    if (!hasNextPage) break;
    if (!isBillingCursor(nextCursor) || seen.has(nextCursor)) return zandaFailure("invalid_response");
    seen.add(nextCursor);
    cursor = nextCursor;
    if (pageNumber === pagesPerBatch - 1) batch.nextCursor = nextCursor;
  }

  const sessions = await zanda.getLinkedRecords(zanda.endpoints.appointment, pending.map(row => row.appointmentId),
    record => endedSession(record, now));
  for (const invoice of pending) {
    const session = sessions.get(invoice.appointmentId);
    if (!session) batch.unverified++;
    else if (session.ended) add(invoice, session.start);
  }
  return { type: "loaded" as const, batch };
}

/** The balance and unsent invoices on Overview share one bounded scan. */
export async function loadOutstanding(zanda: ZandaTransport) {
  const result = await loadBillingBatch(zanda, { unpaidOnly: true });
  if (result.type === "failed") return result;
  const { invoices, unverified, nextCursor } = result.batch;
  const today = getPerthDateKey();
  const unique = new Map(invoices.map(invoice => [invoice.number, invoice]));
  let balance = 0;
  let overdue = 0;
  for (const invoice of unique.values()) {
    balance += invoice.balance;
    if (invoice.due && invoice.due < today) overdue++;
  }
  const unsent = [...unique.values()]
    .filter(invoice => !invoice.emailed)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startAt.localeCompare(a.startAt))
    .map(({ number, client, date, balance }) => ({ number, client, date, balance }));
  return {
    type: "loaded" as const,
    summary: { balance, count: unique.size, overdue, unsent, incomplete: unverified > 0 || nextCursor !== null },
  };
}
