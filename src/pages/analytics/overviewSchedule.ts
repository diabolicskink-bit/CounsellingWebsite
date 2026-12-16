import {
  awaitingOutcomeStates,
  concludedAttendanceStates,
  sessionTimes,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract.ts";
import { attendanceLabel } from "./briefingTime.ts";

/** Breaks shorter than this are routine changeovers, not free time worth showing. */
export const minimumFreeMinutes = 30;

function sessionSlot(booking: UpcomingAppointment, now: number) {
  const times = sessionTimes(booking);
  const past = times.finish <= now;
  const closed = concludedAttendanceStates.has(booking.attendanceState);
  const current = !past && !closed && times.start <= now;
  const unrecorded = past && awaitingOutcomeStates.has(booking.attendanceState);

  return { ...booking, ...times, current, past, closed, unrecorded, label: attendanceLabel(booking, now) };
}

export type SessionSlot = ReturnType<typeof sessionSlot>;

/** The API orders appointments by start time, including earlier sessions today. */
export function overviewSchedule(appointments: UpcomingAppointment[], now: number) {
  const slots = appointments.map(booking => sessionSlot(booking, now));
  const open = slots.filter(slot => !slot.past && !slot.closed);
  return { slots, focus: open[0], following: open[1] };
}

export type DayEntry = { kind: "session"; slot: SessionSlot } | { kind: "free"; minutes: number };

/** One day's sessions with the longer free stretches between them. Overlapping bookings leave no gap. */
export function dayEntries(slots: SessionSlot[]): DayEntry[] {
  const entries: DayEntry[] = [];
  let busyUntil: number | undefined;
  for (const slot of slots) {
    const minutes = busyUntil === undefined ? 0 : (slot.start - busyUntil) / 60_000;
    if (minutes >= minimumFreeMinutes) entries.push({ kind: "free", minutes });
    entries.push({ kind: "session", slot });
    busyUntil = Math.max(busyUntil ?? slot.finish, slot.finish);
  }
  return entries;
}

export function bookedMinutes(slots: SessionSlot[]) {
  return slots.reduce((sum, slot) => sum + slot.minutes, 0);
}

/** Today's bookings, how many are still to start or under way, and when the last one ends. */
export function daySummary(slots: SessionSlot[], today: string) {
  const day = slots.filter(slot => slot.date === today);
  return {
    count: day.length,
    minutes: bookedMinutes(day),
    remaining: day.filter(slot => !slot.past && !slot.closed).length,
    finish: day.reduce<SessionSlot | undefined>((last, slot) => !last || slot.finish > last.finish ? slot : last, undefined),
  };
}
