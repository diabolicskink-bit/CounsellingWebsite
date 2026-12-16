import { getTimeZoneInfo, perthUtcOffsetMinutes } from "../../shared/zonedTime.ts";
import {
  awaitingOutcomeStates,
  concludedAttendanceStates,
  sessionTimes,
  withdrawnAttendanceStates,
} from "../../shared/zanda/session.ts";
import type { AppointmentSchedule } from "../../shared/zanda/appointments.ts";
import { plural } from "../format.ts";

export function appointmentTiming(booking: AppointmentSchedule, now: number) {
  const { attendanceState } = booking;
  if (withdrawnAttendanceStates.has(attendanceState) || concludedAttendanceStates.has(attendanceState)) {
    return "Scheduled time";
  }
  const { start, finish } = sessionTimes(booking);
  if (now >= finish) return "Session time passed";
  if (now >= start) return `${Math.ceil((finish - now) / 60_000)} min remaining`;
  const minutes = Math.ceil((start - now) / 60_000);
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `Starts in ${Math.floor(hours / 24)}d ${hours % 24}h`;
  return `Starts in ${hours}h ${minutes % 60}m`;
}

/**
 * The attendance status to show, if any. The practice moves bookings from Pending straight to
 * Completed and does not use booking confirmation, so states awaiting an outcome show nothing
 * until the session ends, then show that the outcome is missing.
 */
export function sessionStatus(booking: AppointmentSchedule, now: number) {
  const times = sessionTimes(booking);
  const past = times.finish <= now;
  const closed = concludedAttendanceStates.has(booking.attendanceState);
  const current = !past && !closed && times.start <= now;
  const awaiting = awaitingOutcomeStates.has(booking.attendanceState);
  const unrecorded = past && awaiting;
  const label = unrecorded ? "No outcome" : awaiting ? null : booking.attendanceState;
  return { ...times, past, closed, current, unrecorded, label };
}

/** Use the start of the selected booking, including for past sessions across daylight saving. */
export function clientTimeZoneLabel(booking: AppointmentSchedule, timeZone: string) {
  const { start } = sessionTimes(booking);
  try {
    const { abbreviation, offsetMinutes } = getTimeZoneInfo(new Date(start), timeZone);
    const hours = (offsetMinutes - perthUtcOffsetMinutes) / 60;
    if (hours === 0) return abbreviation;
    return `${abbreviation} ${hours > 0 ? "+" : "−"} ${plural(Math.abs(hours), "hour")}`;
  } catch (error) {
    // Keep Zanda's original value if the browser doesn't recognise the zone.
    if (error instanceof RangeError) return timeZone;
    throw error;
  }
}

/** The session in the client's zone, whose offset can depend on the date. */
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
