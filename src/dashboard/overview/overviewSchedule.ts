import { perthTimestamp, shiftDateKey } from "../../shared/dates.ts";
import { sum } from "../../shared/statistics.ts";
import type { PersonalAppointment, UpcomingAppointment } from "../../shared/zanda/appointments.ts";
import { sessionStatus } from "../practice/sessionTime.ts";

/** Breaks shorter than this are routine changeovers, not free time worth showing. */
const minimumFreeMinutes = 30;

export type SessionSlot = UpcomingAppointment & ReturnType<typeof sessionStatus>;

/** The API orders appointments by start time, including earlier sessions today. */
export function overviewSchedule(appointments: UpcomingAppointment[], now: number) {
  const slots = appointments.map(booking => ({ ...booking, ...sessionStatus(booking, now) }));
  const open = slots.filter(slot => !slot.past && !slot.closed);
  return { slots, focus: open[0], following: open[1] };
}

type ScheduleSlot = SessionSlot | PersonalAppointment;
type DayEntry =
  | { kind: "session"; slot: SessionSlot }
  | { kind: "personal"; slot: PersonalAppointment }
  | { kind: "free"; minutes: number };

/** Clip both calendars to the Perth day. Retain the original session date for client links and local times. */
export function agendaDay(date: string, sessions: SessionSlot[], personal: PersonalAppointment[]) {
  const midnight = perthTimestamp(`${date}T00:00`);
  const tomorrow = perthTimestamp(`${shiftDateKey(date, 1)}T00:00`);
  const bookings = [...sessions, ...personal]
    .filter(item => item.start < tomorrow && item.finish > midnight)
    .map(item => ({ ...item, start: Math.max(item.start, midnight), finish: Math.min(item.finish, tomorrow) }))
    .sort((a, b) => a.start - b.start);

  // Count overlapping time once, even if a personal block contains a whole session.
  let busyUntil = midnight;
  let minutes = 0;
  const overlaps = new Set<ScheduleSlot>();
  let latestEnd: ScheduleSlot | undefined;
  for (const slot of bookings) {
    if (latestEnd && slot.start < busyUntil && slot.finish > slot.start) {
      overlaps.add(latestEnd);
      overlaps.add(slot);
    }
    minutes += Math.max(0, slot.finish - Math.max(busyUntil, slot.start)) / 60_000;
    if (slot.finish > busyUntil) {
      busyUntil = slot.finish;
      latestEnd = slot;
    }
  }
  return { date, bookings, overlaps, minutes: Math.round(minutes) };
}

/** Only show free time once both calendars are available. */
export function dayEntries(slots: ScheduleSlot[], showFree = true): DayEntry[] {
  const entries: DayEntry[] = [];
  let busyUntil: number | undefined;
  for (const slot of slots) {
    const minutes = busyUntil === undefined ? 0 : (slot.start - busyUntil) / 60_000;
    if (showFree && minutes >= minimumFreeMinutes) entries.push({ kind: "free", minutes });
    entries.push("title" in slot ? { kind: "personal", slot } : { kind: "session", slot });
    busyUntil = Math.max(busyUntil ?? slot.finish, slot.finish);
  }
  return entries;
}

/** Count a booking on each day it occupies, with only that day's minutes. */
export function daySummary(slots: SessionSlot[], today: string) {
  const start = perthTimestamp(`${today}T00:00`);
  const end = perthTimestamp(`${shiftDateKey(today, 1)}T00:00`);
  const day = slots.filter(slot => slot.start < end && slot.finish > start);
  const remaining = day.filter(slot => !slot.past && !slot.closed);
  return {
    count: day.length,
    minutes: sum(day.map(slot => (Math.min(slot.finish, end) - Math.max(slot.start, start)) / 60_000)),
    remaining: remaining.length,
    finish: remaining.reduce<SessionSlot | undefined>((last, slot) => !last || slot.finish > last.finish ? slot : last, undefined),
  };
}
