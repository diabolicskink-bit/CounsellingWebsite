import { daysBetween, perthTimestamp } from "../dates.ts";
import { median } from "../statistics.ts";
import type { AppointmentSchedule } from "./appointments.ts";

export const overviewDaysAhead = 7;
/** Breaks shorter than this are routine changeovers, not free time worth showing. */
export const minimumFreeMinutes = 30;
/** Past Perth days the practice review checks, and the days after today it searches for a client's next booking. */
export const reviewDaysBack = 28;
export const reviewDaysAhead = 42;
/** Shorter bookings, such as a free consult, are checked for an outcome only. */
export const reviewMinimumMinutes = 30;

/** The practice marks initial clients explicitly, independent of invoice wording and prior attendance. */
export const initialFlag = "Initial Appointment";
export function isInitialAppointment(flag: string | null) {
  return flag?.trim().toLowerCase() === initialFlag.toLowerCase();
}

/** Use up to six recent gaps between distinct visit days, in chronological order. One gap alone isn't typical. */
export function usualGap(completed: string[]) {
  const dates = [...new Set(completed)].slice(-7);
  if (dates.length < 3) return null;
  const gap = median(dates.slice(1).map((date, i) => daysBetween(dates[i], date)));
  return gap === null ? null : Math.round(gap);
}

/** Bookings in these states no longer occupy their slot. */
export const withdrawnAttendanceStates: ReadonlySet<string> = new Set(["Cancelled", "Late Cancellation", "Rescheduled"]);

/** Zanda has recorded the outcome of these bookings. */
export const concludedAttendanceStates: ReadonlySet<string> = new Set(["Completed", "No Show"]);

/** States Zanda leaves on a client booking until its outcome is recorded. */
export const awaitingOutcomeStates: ReadonlySet<string> = new Set(["Pending", "Confirmed", "Arrived", "Undetermined"]);

/** Epoch milliseconds for a booking. An end time before the start finishes the next day. */
export function sessionTimes({ date, startAt, endAt }: Pick<AppointmentSchedule, "date" | "startAt" | "endAt">) {
  const start = perthTimestamp(`${date}T${startAt}`);
  const end = perthTimestamp(`${date}T${endAt}`);
  const overnight = end < start;
  const finish = overnight ? end + 86_400_000 : end;
  return { start, finish, minutes: (finish - start) / 60_000, overnight };
}
