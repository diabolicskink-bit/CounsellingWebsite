import { getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import {
  isStatusChange, readyForFollowUp, type StatusChange,
  type ContinuityReview, type CurrentContinuity, type CurrentContinuityResponse,
} from "../../../shared/zanda/currentContinuity.ts";
import { isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes } from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import { excludedFromFollowUp, type Profile } from "../endpoints/profiles.ts";
import { zandaFailure, type Result } from "../errors.ts";

const historyDays = 180;
const maxProfileReads = 48;
// Leave time for the last five-second profile request before the browser's 30-second deadline.
const profileReadBudgetMs = 20_000;

type Attendance = {
  name: string | null;
  completed: string[];
  firstInitial?: number;
  latest?: Appointment;
  bookings: number;
};

type ReviewWindow = Pick<CurrentContinuity, "today" | "since" | "until" | "historyAvailable">;

function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

/** Use distinct appointment days. A single gap is too little evidence of a usual interval. */
function usualGap(completed: string[]) {
  const dates = [...new Set(completed)].slice(-7);
  if (dates.length < 3) return null;
  const gaps = dates.slice(1).map((date, i) => daysBetween(dates[i], date)).sort((a, b) => a - b);
  const middle = Math.floor(gaps.length / 2);
  return gaps.length % 2 ? gaps[middle] : Math.round((gaps[middle - 1] + gaps[middle]) / 2);
}

/** Recent attendance is enough to review an unbooked client, regardless of their usual gap. */
function forReview(client: Attendance, initialOnly: boolean, { today, historyAvailable }: ReviewWindow): ContinuityReview | null {
  const { latest, completed, name, bookings } = client;
  if (bookings || !latest) return null;
  const { date, attendanceState } = latest.fields;
  const daysSince = daysBetween(date, today);
  const gap = historyAvailable ? usualGap(completed) : null;
  let reason: ContinuityReview["reason"];
  if (attendanceState === "No Show") reason = "missed";
  else if (attendanceState === "Cancelled" || attendanceState === "Late Cancellation") reason = "cancelled";
  else if (attendanceState === "Completed") reason = initialOnly ? "initial" : "unbooked";
  else return null;
  return {
    reason, name, appointmentId: latest.id, statusCheck: null, date, daysSince, usualGap: gap, awaitingSecond: initialOnly,
    lastCompleted: completed[completed.length - 1] ?? null,
  };
}

function summarise(records: Appointment[], now: number, range: ReviewWindow) {
  const { today, since } = range;
  const clients = new Map<number, Attendance>();
  const seen = new Set<number>();
  const weeks = Array.from({ length: reviewDaysAhead / 7 }, (_, index) => ({
    start: shiftDateKey(today, 7 * index), end: shiftDateKey(today, 7 * index + 6),
    initial: 0, other: 0, clients: new Set<number>(),
  }));
  let unlinked = 0;
  let unresolved = 0;
  for (const booking of records) {
    const { date, flag, attendanceState } = booking.fields;
    if (booking.personal || attendanceState === "Rescheduled" || (booking.id && seen.has(booking.id))) continue;
    if (booking.id) seen.add(booking.id);
    const { minutes, finish } = sessionTimes(booking.fields);
    if (minutes < reviewMinimumMinutes || (date < since && attendanceState !== "Completed")) continue;
    const interrupted = attendanceState === "Cancelled" || attendanceState === "Late Cancellation" || attendanceState === "No Show";
    if (finish > now && interrupted) continue;
    const id = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
    if (!id) {
      if (date >= since) unlinked++;
      continue;
    }
    const client: Attendance = clients.get(id) ?? { name: null, completed: [], bookings: 0 };
    clients.set(id, client);
    client.name = booking.linkedClientName ?? client.name;
    if (finish > now) {
      // A session spanning midnight and still underway belongs in the first bucket.
      const week = weeks[Math.max(0, Math.floor(daysBetween(today, date) / 7))];
      if (isInitialAppointment(flag)) week.initial++;
      else week.other++;
      week.clients.add(id);
      client.bookings++;
      continue;
    }
    if (date >= since) client.latest = booking;
    if (attendanceState === "Completed") {
      if (date >= since && isInitialAppointment(flag)) client.firstInitial ??= client.completed.length;
      client.completed.push(date);
    } else if (!interrupted) unresolved++;
  }

  const report: CurrentContinuity = {
    ...range, asOf: now, unlinked, unresolved,
    active: 0, initial: 0, initialOnly: 0, initialBooked: 0, unbooked: 0, oneBooking: 0, multipleBookings: 0,
    weeks: weeks.map(week => ({ ...week, clients: week.clients.size })), review: [], unchecked: [],
  };
  const candidates: { row: ContinuityReview; clientId: number }[] = [];
  for (const [id, client] of clients) {
    const { completed, firstInitial, bookings } = client;
    const initialOnly = firstInitial !== undefined && firstInitial === completed.length - 1;
    if (completed.length && completed[completed.length - 1] >= since) {
      report.active++;
      if (firstInitial !== undefined) report.initial++;
      if (initialOnly) {
        report.initialOnly++;
        if (bookings) report.initialBooked++;
      }
      if (bookings === 0) report.unbooked++;
      else if (bookings === 1) report.oneBooking++;
      else report.multipleBookings++;
    }
    const row = forReview(client, initialOnly, range);
    if (row) candidates.push({ row, clientId: id });
  }
  candidates.sort(({ row: a }, { row: b }) => Number(readyForFollowUp(b, today)) - Number(readyForFollowUp(a, today))
    || b.daysSince - a.daysSince);
  return { report, candidates };
}

function reviewRange(now: number) {
  const today = getPerthDateKey(new Date(now));
  const since = shiftDateKey(today, 1 - reviewDaysAhead);
  const until = shiftDateKey(today, reviewDaysAhead - 1);
  return { today, since, until };
}

export type StatusCheck = (today: string, appointmentId: number, profile: Profile) => string;

export async function loadCurrentContinuity(
  zanda: ZandaResources, statusCheck: StatusCheck,
): Promise<Result<CurrentContinuityResponse>> {
  const now = Date.now();
  const { today, since, until } = reviewRange(now);
  // Separate the longer lookback for usual gaps from the two displayed six-week windows.
  const [history, current] = await Promise.all([
    zanda.appointments.list({ since: shiftDateKey(today, 1 - historyDays), until: shiftDateKey(since, -1) }),
    zanda.appointments.list({ since, until }),
  ]);
  if (current.type === "failed") return current;
  const historyAvailable = history.type === "loaded";
  const records = historyAvailable ? history.records.concat(current.records) : current.records;
  const { report, candidates } = summarise(records, now, { today, since, until, historyAvailable });
  // Even bookings that supply a name need a profile check before prompting follow-up.
  const ids = candidates.map(({ clientId }) => clientId);
  const profiles = await zanda.profiles.getMany(ids, now + profileReadBudgetMs, maxProfileReads);
  for (const { row, clientId } of candidates) {
    const profile = profiles.get(clientId);
    if (!profile) {
      report.unchecked.push({ appointmentId: row.appointmentId, date: row.date });
      continue;
    }
    if (excludedFromFollowUp(profile.status)) continue;
    row.name = profile.name ?? row.name;
    if (row.appointmentId && profile.id && profile.name && !profile.archived) {
      row.statusCheck = statusCheck(today, row.appointmentId, profile);
    }
    report.review.push(row);
  }
  return { type: "loaded", report };
}

/** Rebuild eligibility from the latest diary, then verify the exact profile the owner saw. */
export async function changeFollowUpStatus(zanda: ZandaResources, statusCheck: StatusCheck, change: StatusChange) {
  if (!isStatusChange(change)) return zandaFailure("rejected");
  const now = Date.now();
  const range = reviewRange(now);
  const current = await zanda.appointments.list({ since: range.since, until: range.until });
  if (current.type === "failed") return current;
  const { candidates } = summarise(current.records, now, { ...range, historyAvailable: false });
  const { appointmentId, status } = change;
  const stale = { type: "stale" as const };
  const match = candidates.find(({ row }) => row.appointmentId === appointmentId);
  if (!match) return stale;
  const { clientId } = match;
  const result = await zanda.profiles.getFresh(clientId);
  if (result.type === "failed") return result;
  const profile = result.record;
  if (profile.id !== clientId || profile.archived || !profile.name || excludedFromFollowUp(profile.status)
    || change.statusCheck !== statusCheck(range.today, appointmentId, profile)) return stale;
  return zanda.profiles.setStatus(clientId, status);
}
