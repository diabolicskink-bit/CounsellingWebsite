import { getPerthDateKey } from "../../contracts/analyticsContract";
import type { AppointmentClientSummary } from "../../contracts/appointmentContract";
import { privateRoutePaths } from "../../data/routes";
import { formatTime, parseDateKey, shiftDateKey } from "./analyticsFormatters";

export const weekdayFormat = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const shortDayLabel = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function formatDayLabel(date: string) {
  return dayLabel.format(parseDateKey(date));
}

/** Today, Tomorrow or Yesterday, otherwise a short weekday and date. */
export function relativeDay(date: string, today: string, long = false) {
  if (date === today) return "Today";
  if (date === shiftDateKey(today, 1)) return "Tomorrow";
  if (date === shiftDateKey(today, -1)) return "Yesterday";
  return (long ? dayLabel : shortDayLabel).format(parseDateKey(date));
}

export function relativeTimestamp(timestamp: string, today: string) {
  return `${relativeDay(getPerthDateKey(new Date(timestamp)), today)} ${formatTime(timestamp)}`;
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const rest = Math.round(minutes % 60);
  return rest ? `${Math.floor(minutes / 60)}h ${rest}m` : `${Math.floor(minutes / 60)}h`;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

export function clientName(client: AppointmentClientSummary | null, hidden: boolean) {
  if (hidden) return "Private client";
  return client?.name ?? "Name unavailable";
}

export function bookingName(
  { group, clients }: { group?: string | null; clients: (AppointmentClientSummary | null)[] },
  hidden: boolean,
) {
  if (hidden) return "Private appointment";
  return group ?? (clients.map(client => client?.name ?? "Name unavailable").join(", ") || "No client linked");
}

export function briefingPath(id: number) {
  return `${privateRoutePaths.analyticsAppointment}?id=${id}`;
}
