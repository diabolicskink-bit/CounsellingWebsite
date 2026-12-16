import {
  awaitingOutcomeStates,
  sessionTimes,
  withdrawnAttendanceStates,
} from "../../utils/session.ts";
import type { AppointmentSchedule } from "../../contracts/appointmentContract.ts";
import type { ClientNote, ClientSession } from "../../contracts/clientContract.ts";

const dayMs = 86_400_000;
/** Recent gaps describe the current rhythm better than the whole history. */
const recentGaps = 6;

type Anchor = AppointmentSchedule & { id: number };

/** How a booking turned out, for colour and counting. */
export type SessionOutcome = "completed" | "noShow" | "late" | "withdrawn" | "unrecorded" | "upcoming" | "other";

export function sessionOutcome(session: AppointmentSchedule, now: number): SessionOutcome {
  const { attendanceState } = session;
  if (attendanceState === "Completed") return "completed";
  if (attendanceState === "No Show") return "noShow";
  if (attendanceState === "Late Cancellation") return "late";
  if (withdrawnAttendanceStates.has(attendanceState)) return "withdrawn";
  if (sessionTimes(session).finish > now) return "upcoming";
  // Any other state, such as Reserved, carries no outcome.
  return awaitingOutcomeStates.has(attendanceState) ? "unrecorded" : "other";
}

/** The newest clinical note linked to the booking. */
export function clinicalNote(notes: readonly ClientNote[], sessionId: number) {
  return notes.find(note => note.type === "Clinical" && note.appointmentId === sessionId) ?? null;
}

export function daysBetween(earlier: string, later: string) {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / dayMs);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * The client's course of sessions around one booking. `number` counts completed sessions before
 * the booking, plus the booking itself unless it was missed or withdrawn. `next` is the first
 * booking still on after both the booking and now.
 */
export function courseSummary(sessions: readonly ClientSession[], anchor: Anchor, now: number) {
  const counts: Record<SessionOutcome, number> = {
    completed: 0, noShow: 0, late: 0, withdrawn: 0, unrecorded: 0, upcoming: 0, other: 0,
  };
  const completed: ClientSession[] = [];
  for (const session of sessions) {
    const outcome = sessionOutcome(session, now);
    counts[outcome]++;
    if (session.attendanceState === "Completed") completed.push(session);
  }

  const anchorStart = sessionTimes(anchor).start;
  const anchorOutcome = sessionOutcome(anchor, now);
  const before = completed.filter(session => session.id !== anchor.id && sessionTimes(session).start < anchorStart).length;
  const counted = anchorOutcome === "completed" || anchorOutcome === "upcoming" || anchorOutcome === "unrecorded";

  const gaps = completed.slice(1).map((session, i) => daysBetween(completed[i].date, session.date)).slice(-recentGaps);
  const attended = counts.completed + counts.noShow + counts.late;
  const after = Math.max(anchorStart, now);

  return {
    counts,
    attendance: attended ? counts.completed / attended : null,
    usualGap: gaps.length ? median(gaps) : null,
    first: completed[0] ?? null,
    number: counted ? before + 1 : null,
    next: sessions.find(session => session.id !== anchor.id && !withdrawnAttendanceStates.has(session.attendanceState)
      && sessionTimes(session).start > after) ?? null,
  };
}

export type CatchUp = {
  last: ClientSession | null;
  /** Bookings between the last completed session and this one that did not go ahead or lack an outcome. */
  missed: ClientSession[];
  /** Notes recorded since the last completed session, other than its own. */
  notes: ClientNote[];
};

/** What happened between the last completed session and this booking. */
export function catchUp(sessions: readonly ClientSession[], notes: readonly ClientNote[] | null, anchor: Anchor, now: number): CatchUp {
  const until = sessionTimes(anchor).start;
  const completed = sessions.filter(session => session.attendanceState === "Completed" && sessionTimes(session).start < until);
  const last = completed[completed.length - 1] ?? null;
  const from = last ? sessionTimes(last).start : -Infinity;
  return {
    last,
    missed: sessions.filter(session => {
      const { start } = sessionTimes(session);
      const outcome = sessionOutcome(session, now);
      return session.id !== anchor.id && start > from && start < until && outcome !== "completed" && outcome !== "upcoming";
    }),
    notes: last && notes ? notes.filter(note => note.date !== null && note.date >= last.date
      && note.appointmentId !== last.id && note.appointmentId !== anchor.id) : [],
  };
}
