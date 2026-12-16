import { zandaFailure } from "../errors.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { dayRange, optionalString, text, toZandaDateTime, zandaTimestamp } from "../values.ts";

type PersonalAppointment = { isActive: boolean; start: string; title?: string | null };

function isPersonalAppointment(row: Record<string, unknown>): row is PersonalAppointment {
  return typeof row.isActive === "boolean" && zandaTimestamp(row.start) !== null && optionalString(row.title);
}

export function createPersonalAppointments(transport: ZandaTransport) {
  const page = transport.collection({
    path: "personal-appointments",
    accepts: isPersonalAppointment,
    normalise: row => ({
      active: row.isActive,
      start: toZandaDateTime(zandaTimestamp(row.start)!),
      title: text(row.title),
    }),
  });

  return (context: ReadContext) => async (date: string) => {
    const range = dayRange({ since: date, until: date });
    if (!range) return zandaFailure("rejected");
    const query = { ...range, isActive: "true", sort: "dateFrom:asc" };
    const result = await listPages(cursor => page(context, query, cursor));
    if (result.type === "failed") return result;
    const records = result.records.filter(row => row.active && row.start.slice(0, 10) === date);
    return { type: "loaded" as const, records };
  };
}
