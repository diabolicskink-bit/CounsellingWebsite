import { isDateKey, perthTimestamp } from "../../../shared/dates.ts";
import { isRecord, isZandaId } from "../../../shared/zanda/validation.ts";
import { reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates } from "../../../shared/zanda/session.ts";
import { zandaFailure } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { dayRange, linkedId, linkedIds, nameOf, optionalString, text, toZandaDateTime, validLinks } from "../values.ts";

export type ListAppointmentsRequest = DateRange | { clientId: number };

const historyClientLimit = 32;
const historyBatchSize = 4;

type RawSchedule = { date: string; startAt: string; endAt: string; attendanceState: string };
type RawAppointment = RawSchedule & {
  id?: unknown;
  isActive?: boolean;
  notes?: string | null;
  scheduleReminder?: boolean | null;
  flag?: string | null;
  clientCapacity?: string | null;
  // Broken links are kept as unavailable entries so a bad link cannot hide the whole agenda.
  clients?: unknown;
  invoices?: unknown;
  location?: unknown;
  practitioner?: unknown;
  series?: unknown;
  cancellationReason?: unknown;
};
type RawAppointmentRow = { id?: unknown; isActive: boolean; attendanceState: string; clients?: unknown };

const clockTimePattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/;

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && clockTimePattern.test(value);
}

function isAppointment(row: Record<string, unknown>): row is RawAppointment {
  return typeof row.attendanceState === "string" && isDateKey(row.date)
    && isClockTime(row.startAt) && isClockTime(row.endAt)
    && (row.isActive === undefined || typeof row.isActive === "boolean")
    && (row.scheduleReminder == null || typeof row.scheduleReminder === "boolean")
    && [row.notes, row.flag, row.clientCapacity].every(optionalString);
}

function isAppointmentRow(row: Record<string, unknown>): row is RawAppointmentRow {
  if (typeof row.isActive !== "boolean" || typeof row.attendanceState !== "string") return false;
  // Removed slots can lose their times. Only scheduled rows are returned to callers.
  return !row.isActive || withdrawnAttendanceStates.has(row.attendanceState) || isAppointment(row);
}

function normalise(row: RawAppointment) {
  const { date, startAt, endAt, attendanceState } = row;
  // Preserve second precision for ordering even though the dashboard shows minutes.
  const start = `${date}T${startAt.length === 5 ? startAt + ":00" : startAt.slice(0, 8)}`;
  return {
    id: linkedId(row),
    active: row.isActive === true,
    personal: text(row.clientCapacity) === "Personal Appointment",
    start,
    fields: { date, startAt: startAt.slice(0, 5), endAt: endAt.slice(0, 5), attendanceState, flag: text(row.flag) },
    clientIds: linkedIds(row.clients) ?? [null],
    invoiceIds: linkedIds(row.invoices),
    location: nameOf(row.location),
    practitioner: nameOf(row.practitioner),
    reminder: row.scheduleReminder ?? null,
    recurring: isRecord(row.series),
    notes: text(row.notes),
    reason: nameOf(row.cancellationReason),
  };
}

export type Appointment = ReturnType<typeof normalise>;

export function createAppointments(transport: ZandaTransport) {
  const path = "appointments";
  const appointment = transport.record({
    path, accepts: isAppointment, normalise,
    cache: { ttlSeconds: 15, maxEntries: 32 },
    reusable: row => row.isActive === true && validLinks(row.clients) && validLinks(row.invoices),
  });
  const page = transport.collection({
    path, accepts: isAppointmentRow,
    normalise: row => row.isActive && isAppointment(row) ? normalise(row) : null,
    cache: { ttlSeconds: 30, maxEntries: 4 },
    reusable: (row, query) => {
      const client = query.get("clientId");
      const ids = linkedIds(row.clients);
      return linkedId(row) !== null && ids !== null && ids.every(id => id !== null)
        && (client === null || ids.includes(Number(client)));
    },
  });

  async function list(context: ReadContext, request: ListAppointmentsRequest) {
    const filter = "clientId" in request
      ? isZandaId(request.clientId) && { clientId: String(request.clientId) }
      : dayRange(request);
    if (!filter) return zandaFailure("rejected");
    const query = { ...filter, isActive: "true", sort: "dateFrom:asc" };
    const result = await listPages(cursor => page(context, query, cursor));
    if (result.type === "failed") return result;
    const records = result.records.filter((row): row is Appointment => row !== null)
      .filter(row => !("dateFrom" in filter) || (row.start >= filter.dateFrom && row.start <= filter.dateTo))
      .sort((a, b) => a.start.localeCompare(b.start));
    return { type: "loaded" as const, records };
  }

  /** One page can prove a return. Only a complete, verified history can establish a first session. */
  async function earlierSessions(context: ReadContext, clientIds: readonly number[], before: string) {
    const history = new Map<number, boolean>();
    if (!isDateKey(before)) return history;
    const dateTo = toZandaDateTime(perthTimestamp(`${before}T00:00`) - 1_000);
    const ids = [...new Set(clientIds.filter(isZandaId))].slice(0, historyClientLimit);

    async function check(clientId: number) {
      const result = await page(context, { clientId: String(clientId), dateTo, isActive: "true", sort: "dateFrom:desc" });
      if (result.type === "failed") return undefined;
      let complete = !result.hasNextPage;
      for (const booking of result.records) {
        if (!booking || booking.personal || booking.fields.date >= before) continue;
        if (!booking.id || !booking.clientIds.includes(clientId)) {
          complete = false;
          continue;
        }
        if (booking.fields.attendanceState === "Completed" && sessionTimes(booking.fields).minutes >= reviewMinimumMinutes) {
          return true;
        }
      }
      return complete ? false : undefined;
    }

    for (let start = 0; start < ids.length && !context.blocked; start += historyBatchSize) {
      const batch = ids.slice(start, start + historyBatchSize);
      const results = await Promise.all(batch.map(check));
      results.forEach((seen, index) => {
        if (seen !== undefined) history.set(batch[index], seen);
      });
    }
    return history;
  }

  return (context: ReadContext) => ({
    get: (id: number) => appointment.get(context, id),
    /** Membership verification must always make its own live request. */
    getFresh: (id: number) => appointment.get(context, id, true),
    getMany: (ids: readonly number[]) => appointment.getMany(context, ids),
    list: (request: ListAppointmentsRequest) => list(context, request),
    earlierSessions: (clientIds: readonly number[], before: string) => earlierSessions(context, clientIds, before),
  });
}
