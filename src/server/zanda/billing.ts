import { isBillingCursor, type BillingBatch, type BillingInvoice } from "../../contracts/billingContract.ts";
import { cents, dateOf, linkedId, nameOf, readSchedule, text, toZandaDateTime } from "./records.ts";
import { isRecord, zandaFailure, type ZandaRecord, type ZandaTransport } from "./transport.ts";

const pagesPerBatch = 5;
const dayMs = 86_400_000;

function appointmentStart(value: unknown) {
  const timestamp = text(value);
  if (!timestamp || !dateOf(timestamp) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(timestamp)) {
    return null;
  }
  const start = Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(timestamp) ? timestamp : timestamp + "+08:00");
  return Number.isFinite(start) ? start : null;
}

function endedSession(record: ZandaRecord, now: number) {
  const schedule = readSchedule(record);
  if (!schedule || !linkedId(record)) return null;
  const start = Date.parse(schedule.start + "+08:00");
  const end = Date.parse(`${schedule.fields.date}T${record.endAt}+08:00`);
  if (!Number.isFinite(end)) return null;
  return { start: schedule.start, ended: (end < start ? end + dayMs : end) <= now };
}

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
  type Candidate = Omit<BillingInvoice, "date" | "startAt">;
  const pending: (Candidate & { appointmentId: number })[] = [];

  function add(invoice: Candidate, start: string) {
    batch.invoices.push({ ...invoice, date: start.slice(0, 10), startAt: start.slice(11, 16) });
  }

  for (let pageNumber = 0; pageNumber < pagesPerBatch; pageNumber++) {
    const result = await zanda.getPage("invoices", 100, {
      cursor, filters: { isActive: "true", sort: "id:desc", ...(unpaidOnly ? { isPaid: "false" } : {}) },
    });
    if (result.type === "failed") return result;
    const { items, hasNextPage, nextCursor } = result.page;
    batch.scanned += items.length;

    for (const item of items) {
      if (!isRecord(item) || !isRecord(item.data)) return zandaFailure("invalid_response");
      const invoice = item.data;
      if (invoice.isActive === false || invoice.appointment == null) continue;
      if (invoice.isActive !== true || !isRecord(invoice.appointment)) {
        batch.unverified++;
        continue;
      }
      const start = appointmentStart(invoice.appointment.appointmentStart);
      if (start !== null && start >= now) continue;

      const charges = cents(invoice.totalCharges);
      const paid = cents(invoice.totalPayments);
      const emailed = dateOf(invoice.emailedAt);
      const number = typeof invoice.invoiceNumber === "number" ? String(invoice.invoiceNumber) : text(invoice.invoiceNumber);
      if (charges === null || paid === null || !number || (invoice.emailedAt != null && !emailed)) {
        batch.unverified++;
        continue;
      }
      const balance = charges - paid;
      if (balance <= 0 && (unpaidOnly || emailed)) continue;

      const appointmentId = linkedId(invoice.appointment);
      const row = {
        number, client: nameOf(invoice.providedTo), payer: text(invoice.payableBy), appointmentId,
        emailed, due: dateOf(invoice.invoiceDueDate), charges, paid, balance,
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

  const sessions = await zanda.getLinkedRecords("appointments", pending.map(row => row.appointmentId),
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
  const today = toZandaDateTime(Date.now()).slice(0, 10);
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
