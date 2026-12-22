import type { AppointmentSchedule } from "../../../shared/zanda/appointments.ts";
import type { ClientSession } from "../../../shared/zanda/client.ts";
import {
  awaitingOutcomeStates, reviewMinimumMinutes, sessionTimes, usualGap, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";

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

/**
 * Attendance and session numbers follow the practice report's duration rule. Keep short bookings
 * visible in the diary, including when the next appointment is a short call.
 */
export function courseSummary(sessions: readonly ClientSession[], anchor: Anchor, now: number) {
  const counts: Record<SessionOutcome, number> = {
    completed: 0, noShow: 0, late: 0, withdrawn: 0, unrecorded: 0, upcoming: 0, other: 0,
  };
  const anchorTime = sessionTimes(anchor);
  let next: ClientSession | null = null;
  let earlierBooking = false;
  const completed: ClientSession[] = [];
  for (const session of sessions) {
    const outcome = sessionOutcome(session, now);
    const { start, finish, minutes } = sessionTimes(session);
    if (!next && session.id !== anchor.id && start > anchorTime.start && outcome === "upcoming") next = session;
    if (minutes < reviewMinimumMinutes) continue;
    if (outcome === "upcoming" && start < anchorTime.start) earlierBooking = true;
    if (finish > now && outcome !== "upcoming" && outcome !== "withdrawn") continue;
    counts[outcome]++;
    if (outcome === "completed") completed.push(session);
  }

  const anchorOutcome = sessionOutcome(anchor, now);
  const before = completed.filter(session => session.id !== anchor.id && sessionTimes(session).start < anchorTime.start);
  // Only the first upcoming booking has a meaningful session number yet.
  const counted = !earlierBooking && anchorTime.minutes >= reviewMinimumMinutes
    && (anchorOutcome === "completed" || anchorOutcome === "upcoming" || anchorOutcome === "unrecorded");
  const attended = counts.completed + counts.noShow + counts.late;

  return {
    counts,
    attendance: attended ? counts.completed / attended : null,
    usualGap: usualGap(completed.map(session => session.date)),
    first: completed[0] ?? null,
    number: counted ? before.length + 1 : null,
    previous: before.at(-1) ?? null,
    next,
  };
}

export type CourseSummary = ReturnType<typeof courseSummary>;
