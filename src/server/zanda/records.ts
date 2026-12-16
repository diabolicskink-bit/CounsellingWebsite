import { isAnalyticsDateKey } from "../../contracts/analyticsContract.ts";
import { parseZandaId } from "../../contracts/appointmentContract.ts";

/** Zanda interprets and returns local dates and times in this zone. */
export const zandaTimeZone = "Australia/Perth";
export type ZandaRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is ZandaRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Bookings in these states no longer occupy their slot. */
export const withdrawnAttendanceStates = new Set(["Cancelled", "Late Cancellation", "Rescheduled"]);
const clockTimePattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/;

const zandaDateTimeFormat = new Intl.DateTimeFormat("en-AU", {
  timeZone: zandaTimeZone,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The offset-free local date-time Zanda expects in filters, for example `2027-01-01T09:00:00`. */
export function toZandaDateTime(time: number) {
  const parts = zandaDateTimeFormat.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
}

/** A trimmed, non-empty string, or null. */
export function text(value: unknown) {
  return typeof value === "string" ? value.trim() || null : null;
}

/** The name of a linked object such as `{ id, name }`. */
export function nameOf(value: unknown) {
  return isRecord(value) ? text(value.name) : null;
}

/** The date part of a Zanda date or date-time. */
export function dateOf(value: unknown) {
  const date = text(value)?.slice(0, 10);
  return isAnalyticsDateKey(date) ? date : null;
}

export function linkedId(value: unknown) {
  return isRecord(value) ? parseZandaId(value.id) : null;
}

/** Zanda sends null for an empty collection. A missing or malformed collection is unknown. */
export function linkedIds(value: unknown) {
  if (value === null) return [];
  return Array.isArray(value) ? value.map(linkedId) : null;
}

export function cents(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const amount = String(value).trim();
  if (!/^-?\d+(\.\d{1,2}0*)?$/.test(amount)) return null;
  const result = Math.round(Number(amount) * 100);
  return Number.isSafeInteger(result) ? result : null;
}

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && clockTimePattern.test(value);
}

/** Keep seconds for filtering and sorting, even though the dashboard displays minutes. */
export function readSchedule(record: ZandaRecord) {
  const { date, startAt, endAt, attendanceState } = record;
  if (typeof attendanceState !== "string" || !isAnalyticsDateKey(date) || !isClockTime(startAt) || !isClockTime(endAt)) {
    return null;
  }
  const startTime = startAt.length === 5 ? `${startAt}:00` : startAt.slice(0, 8);
  return {
    start: `${date}T${startTime}`,
    fields: { date, startAt: startAt.slice(0, 5), endAt: endAt.slice(0, 5), attendanceState, flag: text(record.flag) },
  };
}
