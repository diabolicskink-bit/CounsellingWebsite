import { perthTimestamp, shiftDateKey } from "../../shared/dates.ts";
import { minimumFreeMinutes } from "../../shared/zanda/session.ts";
import type { DayAppointments } from "../zanda/services/agenda.ts";

type Session = NonNullable<DayAppointments["clients"]>[number];
type Personal = NonNullable<DayAppointments["personal"]>[number];

export type PlanEntry =
  | ({ kind: "session" } & Session)
  | ({ kind: "personal"; allDay: boolean } & Personal)
  | { kind: "free"; minutes: number };

type Booking = Exclude<PlanEntry, { kind: "free" }>;

export type DayPlan = {
  entries: PlanEntry[];
  sessions: number;
  /** Client session time, each session counted in full. */
  bookedMinutes: number;
  firstStart: number | null;
  lastFinish: number | null;
};

const minute = 60_000;

/** Both calendars in start order. Free time appears only when neither calendar failed. */
export function dayPlan(date: string, { clients, personal }: DayAppointments): DayPlan {
  const midnight = perthTimestamp(`${date}T00:00`);
  const tomorrow = perthTimestamp(`${shiftDateKey(date, 1)}T00:00`);
  const sessions = clients ?? [];
  const booked: Booking[] = [
    ...sessions.map(session => ({ kind: "session" as const, ...session })),
    // A block covering the whole day, such as leave, would otherwise hide every gap.
    ...(personal ?? []).map(block => ({
      kind: "personal" as const, ...block, allDay: block.start <= midnight && (block.finish ?? 0) >= tomorrow - minute,
    })),
  ].sort((left, right) => left.start - right.start);

  const showFree = clients !== null && personal !== null;
  const entries: PlanEntry[] = [];
  let busyUntil: number | undefined;
  for (const entry of booked) {
    const allDay = entry.kind === "personal" && entry.allDay;
    const gap = busyUntil === undefined || allDay ? 0 : (entry.start - busyUntil) / minute;
    if (showFree && gap >= minimumFreeMinutes) entries.push({ kind: "free", minutes: gap });
    entries.push(entry);
    if (!allDay) {
      const finish = entry.finish ?? entry.start;
      busyUntil = Math.max(busyUntil ?? finish, finish);
    }
  }

  return {
    entries,
    sessions: sessions.length,
    bookedMinutes: Math.round(sessions.reduce((total, { start, finish }) => total + (finish - start) / minute, 0)),
    firstStart: sessions.length ? Math.min(...sessions.map(session => session.start)) : null,
    lastFinish: sessions.length ? Math.max(...sessions.map(session => session.finish)) : null,
  };
}
