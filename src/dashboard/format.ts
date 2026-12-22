import { getPerthDateKey, shiftDateKey } from "../shared/dates.ts";

export { shiftDateKey };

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
const shortDateFormatter = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const shortMonthFormatter = new Intl.DateTimeFormat("en-AU", { month: "short", timeZone: "UTC" });

export function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function formatDate(dateKey: string, compact = false) {
  return (compact ? compactDateFormatter : displayDateFormatter).format(parseDateKey(dateKey));
}

/** Day and month only, such as `21 Dec`. */
export function formatShortDate(dateKey: string) {
  return shortDateFormatter.format(parseDateKey(dateKey));
}

/** An ISO timestamp or epoch milliseconds as a Perth clock time. */
export function formatTime(timestamp: string | number) {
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

/** The abbreviated month name alone, such as `Dec`. */
export function formatShortMonth(monthKey: string) {
  return shortMonthFormatter.format(parseMonthKey(monthKey));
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

/** `Today`, `Yesterday` or `N days ago`, for a count of whole calendar days. */
export function daysAgo(days: number) {
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

/** A CSS length for a bar sized as a share of the total. An empty total gives an empty bar. */
export function cssPercent(count: number, total: number) {
  return `${total ? 100 * count / total : 0}%`;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}
