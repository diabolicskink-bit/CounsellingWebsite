import { getPerthDateKey } from "../../../shared/dates.ts";
import { zandaFailure } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { dayRange, optionalString, text, zandaTimestamp } from "../values.ts";

type PersonalAppointment = { isActive: boolean; start: string; end?: unknown; title?: string | null };

function isPersonalAppointment(row: Record<string, unknown>): row is PersonalAppointment {
  return typeof row.isActive === "boolean" && zandaTimestamp(row.start) !== null && optionalString(row.title);
}

export function createPersonalAppointments(transport: ZandaTransport) {
  const page = transport.collection({
    path: "personal-appointments",
    accepts: isPersonalAppointment,
    normalise: row => ({
      active: row.isActive,
      start: zandaTimestamp(row.start)!,
      finish: zandaTimestamp(row.end),
      title: text(row.title),
    }),
  });

  async function list(context: ReadContext, dates: DateRange) {
    const range = dayRange(dates);
    if (!range) return zandaFailure("rejected");
    const query = { ...range, isActive: "true", sort: "dateFrom:asc" };
    const result = await listPages(cursor => page(context, query, cursor));
    if (result.type === "failed") return result;
    const records = result.records.filter(row => {
      const date = getPerthDateKey(new Date(row.start));
      return row.active && date >= dates.since && date <= dates.until;
    });
    return { type: "loaded" as const, records };
  }

  return (context: ReadContext) => ({
    /** Blocks starting on these Perth dates. Zanda filters by start, not by overlap. */
    list: (dates: DateRange) => list(context, dates),
  });
}
