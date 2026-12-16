import type { AppointmentSchedule } from "../../contracts/appointmentContract.ts";

/** Perth has a fixed UTC offset. The client's offset depends on the date of the session. */
export function sessionTimes({ date, startAt, endAt }: AppointmentSchedule) {
  const start = Date.parse(`${date}T${startAt}:00+08:00`);
  const end = Date.parse(`${date}T${endAt}:00+08:00`);
  const finish = end < start ? end + 86_400_000 : end;
  return { start, finish, minutes: (finish - start) / 60_000, overnight: end < start };
}

export function appointmentTiming(booking: AppointmentSchedule, now: number) {
  const { start, finish } = sessionTimes(booking);
  if (["Cancelled", "Late Cancellation", "Rescheduled", "No Show", "Completed"].includes(booking.attendanceState)) {
    return "Scheduled time";
  }
  if (now >= finish) return "Session time passed";
  if (now >= start) return `${Math.ceil((finish - now) / 60_000)} min remaining`;
  const minutes = Math.ceil((start - now) / 60_000);
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `Starts in ${Math.floor(hours / 24)}d ${hours % 24}h`;
  return `Starts in ${hours}h ${minutes % 60}m`;
}

export function clientSessionTime(booking: AppointmentSchedule, timeZone: string) {
  const { start, finish } = sessionTimes(booking);
  try {
    const day = new Intl.DateTimeFormat("en-AU", { timeZone, weekday: "short", day: "numeric", month: "short" });
    const clock = new Intl.DateTimeFormat("en-AU", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const endDate = day.format(start) === day.format(finish) ? "" : `${day.format(finish)} · `;
    return `${day.format(start)} · ${clock.format(start)}–${endDate}${clock.format(finish)}`;
  } catch {
    return "Local time unavailable";
  }
}

export function daysBetweenSessions(earlier: string, later: string) {
  const days = (Date.parse(later) - Date.parse(earlier)) / 86_400_000;
  return days === 0 ? "Same day" : `${days} ${days === 1 ? "day" : "days"} apart`;
}
