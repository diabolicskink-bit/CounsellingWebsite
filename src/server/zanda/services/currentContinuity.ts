import { daysBetween, getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import { median } from "../../../shared/statistics.ts";
import {
  diaryWeeks, excludedFromFollowUp, isStatusChange, readyForFollowUp, type StatusChange,
  type BookedClient, type ContinuityReview, type CurrentContinuity, type CurrentContinuityResponse,
} from "../../../shared/zanda/currentContinuity.ts";
import { isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes } from "../../../shared/zanda/session.ts";
import { soleClientId, type Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Profile } from "../endpoints/profiles.ts";
import { zandaFailure, type Result } from "../errors.ts";

/** Older attendance supplies the last completed visit and usual gap. */
const gapLookbackDays = 180;
const maxProfileReads = 48;
// Leave time for the last five-second profile request before the browser's 30-second deadline.
const profileReadBudgetMs = 20_000;
/** Bookings that ended without a session. They count once their time has passed. */
const interruptedStates: ReadonlySet<string> = new Set(["Cancelled", "Late Cancellation", "No Show"]);

type ClientActivity = {
  /** Completion dates in appointment order, including the lookback. */
  completed: string[];
  /** Index in `completed` of the first flagged completion in the active window. */
  firstInitial?: number;
  /** The latest ended booking in the active window, whatever its outcome. */
  latest?: Appointment;
  /** Bookings still to come or underway. */
  bookings: number;
  /** The earliest of those bookings. */
  next?: Appointment;
};

type SummaryWindow = Pick<CurrentContinuity, "today" | "since" | "until" | "historyAvailable">;

/** The rounded median of up to six gaps between distinct days. A single gap is too little evidence. */
function usualGap(completed: string[]) {
  const dates = [...new Set(completed)].slice(-7);
  const gaps = dates.slice(1).map((date, i) => daysBetween(dates[i], date));
  const gap = gaps.length > 1 ? median(gaps) : null;
  return gap === null ? null : Math.round(gap);
}

/** Recent attendance is enough to review an unbooked client, regardless of their usual gap. */
function reviewRowFor(client: ClientActivity, initialOnly: boolean, { today, historyAvailable }: SummaryWindow) {
  const { latest, completed, bookings } = client;
  if (bookings || !latest) return null;
  const { date, attendanceState } = latest.fields;
  let reason: ContinuityReview["reason"];
  if (attendanceState === "No Show") reason = "missed";
  else if (interruptedStates.has(attendanceState)) reason = "cancelled";
  else if (attendanceState === "Completed") reason = initialOnly ? "initial" : "unbooked";
  else return null;
  const row: ContinuityReview = {
    reason, name: null, appointmentId: latest.id, statusCheck: null, date,
    daysSince: daysBetween(date, today),
    usualGap: historyAvailable ? usualGap(completed) : null,
    awaitingSecond: initialOnly,
    lastCompleted: completed.at(-1) ?? null,
  };
  return row;
}

function bookedRowFor(
  next: Appointment, client: ClientActivity, initialOnly: boolean, { historyAvailable }: SummaryWindow,
): BookedClient {
  const { date, startAt, flag } = next.fields;
  return {
    name: null, appointmentId: next.id, next: date, startAt, upcoming: client.bookings,
    lastSeen: client.completed.at(-1) ?? null,
    usualGap: historyAvailable ? usualGap(client.completed) : null,
    firstSession: isInitialAppointment(flag),
    awaitingSecond: initialOnly,
  };
}

/** Caseload figures, prioritised review candidates and booked clients, before any profile is read. */
function summarise(bookings: Appointment[], now: number, window: SummaryWindow) {
  const { today, since } = window;
  const clients = new Map<number, ClientActivity>();
  const weeks = Array.from({ length: diaryWeeks }, (_, index) => ({
    start: shiftDateKey(today, 7 * index), end: shiftDateKey(today, 7 * index + 6),
    initial: 0, other: 0, clients: new Set<number>(),
  }));
  let unlinked = 0;
  let unresolved = 0;
  for (const booking of bookings) {
    const { date, flag, attendanceState } = booking.fields;
    if (booking.personal || attendanceState === "Rescheduled") continue;
    const { minutes, finish } = sessionTimes(booking.fields);
    if (minutes < reviewMinimumMinutes || (date < since && attendanceState !== "Completed")) continue;
    const interrupted = interruptedStates.has(attendanceState);
    if (finish > now && interrupted) continue;
    const id = soleClientId(booking);
    if (!id) {
      if (date >= since) unlinked++;
      continue;
    }
    const client = clients.get(id) ?? { completed: [], bookings: 0 };
    clients.set(id, client);
    if (finish > now) {
      // A session spanning midnight and still underway belongs in the first week.
      const week = weeks[Math.max(0, Math.floor(daysBetween(today, date) / 7))];
      if (isInitialAppointment(flag)) week.initial++;
      else week.other++;
      week.clients.add(id);
      client.bookings++;
      client.next ??= booking;
      continue;
    }
    if (date >= since) client.latest = booking;
    if (attendanceState === "Completed") {
      if (date >= since && isInitialAppointment(flag)) client.firstInitial ??= client.completed.length;
      client.completed.push(date);
    } else if (!interrupted) unresolved++;
  }

  const report: CurrentContinuity = {
    ...window, asOf: now, unlinked, unresolved,
    active: 0, initial: 0, initialOnly: 0, initialBooked: 0, unbooked: 0, oneBooking: 0, multipleBookings: 0,
    weeks: weeks.map(week => ({ ...week, clients: week.clients.size })), review: [], booked: [], unchecked: [],
  };
  const candidates: { row: ContinuityReview; clientId: number }[] = [];
  const booked: { row: BookedClient; clientId: number }[] = [];
  for (const [clientId, client] of clients) {
    const { completed, firstInitial, bookings } = client;
    const initialOnly = firstInitial !== undefined && firstInitial === completed.length - 1;
    const lastCompleted = completed.at(-1);
    if (lastCompleted && lastCompleted >= since) {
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
    const row = reviewRowFor(client, initialOnly, window);
    if (row) candidates.push({ row, clientId });
    if (client.next) booked.push({ clientId, row: bookedRowFor(client.next, client, initialOnly, window) });
  }
  candidates.sort(({ row: a }, { row: b }) => Number(readyForFollowUp(b, today)) - Number(readyForFollowUp(a, today))
    || b.daysSince - a.daysSince);
  booked.sort(({ row: a }, { row: b }) => a.next.localeCompare(b.next) || a.startAt.localeCompare(b.startAt));
  return { report, candidates, booked };
}

/** The 42 Perth dates ending today and the 42 beginning today. */
function diaryWindows(now: number) {
  const today = getPerthDateKey(new Date(now));
  return { today, since: shiftDateKey(today, 1 - reviewDaysAhead), until: shiftDateKey(today, reviewDaysAhead - 1) };
}

export type StatusCheck = (today: string, appointmentId: number, profile: Profile) => string;

export async function loadCurrentContinuity(
  zanda: ZandaResources, statusCheck: StatusCheck | null,
): Promise<Result<CurrentContinuityResponse>> {
  const now = Date.now();
  const { today, since, until } = diaryWindows(now);
  const [lookback, current] = await Promise.all([
    zanda.appointments.list({ since: shiftDateKey(today, 1 - gapLookbackDays), until: shiftDateKey(since, -1) }),
    zanda.appointments.list({ since, until }),
  ]);
  if (current.type === "failed") return current;
  const historyAvailable = lookback.type === "loaded";
  const bookings = historyAvailable ? lookback.records.concat(current.records) : current.records;
  const { report, candidates, booked } = summarise(bookings, now, { today, since, until, historyAvailable });

  // Only Clients needs the named roster and status controls. Keep Overview's request allowance
  // available for the schedule, outstanding invoices and sessions to close off.
  const ids = candidates.map(({ clientId }) => clientId);
  if (statusCheck) ids.push(...booked.map(({ clientId }) => clientId));
  const profiles = await zanda.profiles.getMany(ids, now + profileReadBudgetMs, maxProfileReads);
  for (const { row, clientId } of candidates) {
    const profile = profiles.get(clientId);
    if (!profile) {
      report.unchecked.push({ appointmentId: row.appointmentId, date: row.date });
      continue;
    }
    if (excludedFromFollowUp(profile.status)) continue;
    row.name = profile.name;
    if (statusCheck && row.appointmentId && profile.id && profile.name && !profile.archived) {
      row.statusCheck = statusCheck(today, row.appointmentId, profile);
    }
    report.review.push(row);
  }
  for (const { row, clientId } of booked) {
    row.name = profiles.get(clientId)?.name ?? null;
    report.booked.push(row);
  }
  return { type: "loaded", report };
}

export async function loadCaseloadSummary(zanda: ZandaResources) {
  const result = await loadCurrentContinuity(zanda, null);
  if (result.type === "failed") return result;
  const { booked, ...report } = result.report;
  return { type: "loaded" as const, report };
}

/** Rebuild eligibility from the latest diary, then verify the exact profile the owner saw. */
export async function changeFollowUpStatus(zanda: ZandaResources, statusCheck: StatusCheck, change: StatusChange) {
  if (!isStatusChange(change)) return zandaFailure("rejected");
  const stale = { type: "stale" as const };
  const now = Date.now();
  const { today, since, until } = diaryWindows(now);
  const current = await zanda.appointments.list({ since, until });
  if (current.type === "failed") return current;

  const { appointmentId, status } = change;
  const { candidates } = summarise(current.records, now, { today, since, until, historyAvailable: false });
  const clientId = candidates.find(({ row }) => row.appointmentId === appointmentId)?.clientId;
  if (!clientId) return stale;

  const result = await zanda.profiles.getFresh(clientId);
  if (result.type === "failed") return result;
  const profile = result.record;
  if (profile.id !== clientId || profile.archived || !profile.name || excludedFromFollowUp(profile.status)
    || change.statusCheck !== statusCheck(today, appointmentId, profile)) return stale;
  return zanda.profiles.setStatus(clientId, status);
}
