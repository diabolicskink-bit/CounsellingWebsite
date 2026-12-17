import { perthTimestamp } from "../../shared/dates.ts";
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

/** Only the Schedule card combines both calendars. Clip multi-day personal blocks to each Perth day. */
export function agendaDay(date: string, sessions: SessionSlot[], personal: PersonalAppointment[]) {
  const midnight = perthTimestamp(`${date}T00:00`);
  const tomorrow = midnight + 86_400_000;
  const blocks = personal.filter(item => item.start < tomorrow && item.finish > midnight)
    .map(({ start, finish, title }) => ({
      title, start: Math.max(start, midnight), finish: Math.min(finish, tomorrow),
    }));
  const bookings = [...sessions.filter(slot => slot.date === date), ...blocks]
    .sort((a, b) => a.start - b.start);

  // Count overlapping time once, even if a personal block contains a whole session.
  let busyUntil = midnight;
  let minutes = 0;
  for (const slot of bookings) {
    minutes += Math.max(0, slot.finish - Math.max(busyUntil, slot.start)) / 60_000;
    busyUntil = Math.max(busyUntil, slot.finish);
  }
  return { date, bookings, minutes: Math.round(minutes) };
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
