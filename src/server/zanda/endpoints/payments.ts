import { isDateKey } from "../../../shared/dates.ts";
import { type Result, zandaFailure } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { cents, linkedId } from "../values.ts";

type RawPayment = { isActive: false } | { isActive: true; receivedAt: string; total?: unknown };
type Payment = { date: string; amount: number };

function isPayment(row: Record<string, unknown>): row is RawPayment {
  return row.isActive === false || (row.isActive === true && isDateKey(row.receivedAt));
}

/** Use the receipt date and count the payment once, even when it covers several invoices. */
export function createPayments(transport: ZandaTransport) {
  const page = transport.collection({
    path: "payments",
    accepts: isPayment,
    normalise: row => row.isActive
      ? { id: linkedId(row), date: row.receivedAt, amount: cents(row.total) }
      : null,
  });

  async function list(context: ReadContext, { since, until }: DateRange): Promise<Result<{ records: Payment[] }>> {
    if (!isDateKey(since) || !isDateKey(until) || since > until) return zandaFailure("rejected");
    const query = { isActive: "true", receivedAfter: since, receivedBefore: until, sort: "id:asc" };
    const result = await listPages(cursor => page(context, query, cursor));
    if (result.type === "failed") return result;

    const payments = new Map<number, Payment>();
    for (const row of result.records) {
      if (!row || row.date < since || row.date > until) continue;
      const { id, date, amount } = row;
      if (id === null || amount === null) return zandaFailure("invalid_response");
      const previous = payments.get(id);
      if (previous && (previous.date !== date || previous.amount !== amount)) return zandaFailure("invalid_response");
      payments.set(id, { date, amount });
    }
    return { type: "loaded", records: [...payments.values()] };
  }

  return (context: ReadContext) => ({
    list: (range: DateRange) => list(context, range),
  });
}
