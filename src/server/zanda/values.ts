import type { DateRange } from "./models.ts";
import { isDateKey, perthTimestamp } from "../../shared/dates.ts";
import { isRecord, parseZandaId } from "../../shared/zanda/validation.ts";

/** Zanda interprets and returns local dates and times in this zone. */
export const zandaTimeZone = "Australia/Perth";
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
  return isDateKey(date) ? date : null;
}

const timestampPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/;
const offsetPattern = /(Z|[+-]\d\d:\d\d)$/;

/** Zanda includes an offset. Interpret a time without one in the requested Perth zone. */
export function zandaTimestamp(value: unknown) {
  const timestamp = text(value);
  if (!timestamp || !dateOf(timestamp) || !timestampPattern.test(timestamp)) return null;
  const start = offsetPattern.test(timestamp) ? Date.parse(timestamp) : perthTimestamp(timestamp);
  return Number.isFinite(start) ? start : null;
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

export function optionalString(value: unknown) {
  return value == null || typeof value === "string";
}

export function optionalNumberOrText(value: unknown) {
  return typeof value === "number" || optionalString(value);
}

export function validLinks(value: unknown) {
  return linkedIds(value)?.every(id => id !== null) === true;
}

export function dayRange({ since, until }: DateRange) {
  if (!isDateKey(since) || !isDateKey(until) || since > until) return null;
  return { dateFrom: `${since}T00:00:00`, dateTo: `${until}T23:59:59` };
}
