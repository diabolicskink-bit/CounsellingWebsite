import { getPerthDateKey } from "../shared/dates.ts";

const perthTimeFormatter = new Intl.DateTimeFormat("en-AU", {
  hour: "2-digit",
  hour12: false,
  minute: "2-digit",
  timeZone: "Australia/Perth",
});

const displayDateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
  weekday: "long",
  year: "numeric",
});

const compactDateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

const monthFormatter = new Intl.DateTimeFormat("en-AU", {
  month: "long",
  timeZone: "UTC",
  year: "numeric",
});

export const weekdayFormat = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const shortDayLabel = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function shiftDateKey(dateKey: string, offset: number) {
  const shiftedDate = parseDateKey(dateKey);
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + offset);
  return shiftedDate.toISOString().slice(0, 10);
}

export function formatDate(dateKey: string, compact = false) {
  return (compact ? compactDateFormatter : displayDateFormatter).format(parseDateKey(dateKey));
}

export function formatTime(timestamp: string) {
  return perthTimeFormatter.format(new Date(timestamp));
}

export function formatPerthDate(timestamp: string) {
  return formatDate(getPerthDateKey(new Date(timestamp)), true);
}

export function formatDateTime(timestamp: string) {
  return `${formatPerthDate(timestamp)} at ${formatTime(timestamp)}`;
}

function parseMonthKey(monthKey: string) {
  return parseDateKey(`${monthKey}-01`);
}

export function shiftMonthKey(monthKey: string, offset: number) {
  const shiftedMonth = parseMonthKey(monthKey);
  shiftedMonth.setUTCMonth(shiftedMonth.getUTCMonth() + offset);
  return shiftedMonth.toISOString().slice(0, 7);
}

export function formatMonth(monthKey: string) {
  return monthFormatter.format(parseMonthKey(monthKey));
}

export function formatDayLabel(date: string) {
  return dayLabel.format(parseDateKey(date));
}

/** Use a relative label for nearby days. Full dates include the year for session history. */
export function relativeDay(date: string, today: string, style: "short" | "long" | "full" = "short") {
  if (date === today) return "Today";
  if (date === shiftDateKey(today, 1)) return "Tomorrow";
  if (date === shiftDateKey(today, -1)) return "Yesterday";
  if (style === "full") return formatDate(date);
  return (style === "long" ? dayLabel : shortDayLabel).format(parseDateKey(date));
}

export function relativeTimestamp(timestamp: string, today: string) {
  return `${relativeDay(getPerthDateKey(new Date(timestamp)), today)} ${formatTime(timestamp)}`;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}
