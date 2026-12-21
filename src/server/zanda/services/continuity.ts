import { getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import type { PracticePeriod } from "../../../shared/practicePeriod.ts";
import {
  initialWindowDays, type ContinuityGroup, type ContinuityPeriod, type ContinuityReport,
  type ContinuityResponse, type FollowUp, type GroupTotals, type InitialSessions,
} from "../../../shared/zanda/continuity.ts";
import {
  isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";

type Visit = { date: string; initial: boolean; outcome: "attended" | "booked" | "unresolved" };

function emptyPeriod(): ContinuityPeriod {
  return {
    clients: 0, sessions: 0, unlinked: 0, frequency: [0, 0, 0, 0, 0],
    initials: {
      total: 0, observed: 0, second: 0, third: 0, recent: 0, recentReturned: 0, recentThird: 0, recentBooked: 0, incomplete: 0,
    },
  };
}

function emptyGroup(): GroupTotals {
  return { clients: 0, sessions: 0, repeat: 0 };
}

function emptyOutcomes(): FollowUp {
  return { attended: 0, booked: 0, unresolved: 0, none: 0 };
}

/** Lists arrive in appointment order. Keep each profile's sequence in that order, including open outcomes. */
function clientVisits(
  bookings: Appointment[], period: PracticePeriod, current: ContinuityPeriod, previous: ContinuityPeriod, now: number,
) {
  const clients = new Map<number, Visit[]>();
  const seen = new Set<number>();
  for (const booking of bookings) {
    const { date, flag, attendanceState } = booking.fields;
    if (booking.personal || withdrawnAttendanceStates.has(attendanceState) || attendanceState === "No Show") continue;
    if (booking.id && seen.has(booking.id)) continue;
    if (booking.id) seen.add(booking.id);
    const { minutes, finish } = sessionTimes(booking.fields);
    if (minutes < reviewMinimumMinutes) continue;
    const outcome = finish > now ? "booked" : attendanceState === "Completed" ? "attended" : "unresolved";
    const client = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
    if (!client) {
      if (date <= period.end && outcome === "attended") (date >= period.start ? current : previous).unlinked++;
      continue;
    }
    const visits = clients.get(client) ?? [];
    visits.push({ date, initial: isInitialAppointment(flag), outcome });
    clients.set(client, visits);
  }
  return clients;
}

/** Start at the first flagged completion in this period, regardless of prior attendance. */
function countInitial(
  totals: InitialSessions, start: Visit, visits: Visit[], availableThrough: string, today: string,
) {
  totals.total++;
  const deadline = shiftDateKey(start.date, initialWindowDays);
  const later = visits.slice(visits.indexOf(start) + 1).filter(visit => visit.date <= deadline);
  const attended = later.filter(visit => visit.outcome === "attended").length;
  if (deadline > availableThrough || later.some(visit => visit.outcome === "unresolved")) {
    totals.incomplete++;
  } else if (deadline >= today) {
    totals.recent++;
    if (attended) totals.recentReturned++;
    else if (later.some(visit => visit.outcome === "booked")) totals.recentBooked++;
    if (attended >= 2) totals.recentThird++;
  } else {
    totals.observed++;
    if (attended >= 1) totals.second++;
    if (attended >= 2) totals.third++;
  }
}

function countPeriod(
  totals: ContinuityPeriod, held: Visit[], visits: Visit[], availableThrough: string, today: string,
) {
  if (!held.length) return false;
  totals.clients++;
  totals.sessions += held.length;
  totals.frequency[Math.min(held.length, 5) - 1]++;
  const first = held.find(visit => visit.initial);
  if (first) countInitial(totals.initials, first, visits, availableThrough, today);
  return !!first;
}

function gapDistribution(days: number[]): ContinuityReport["gaps"] {
  const counts: ContinuityReport["gaps"]["counts"] = [0, 0, 0, 0, 0];
  for (const gap of days) counts[gap <= 7 ? 0 : gap <= 14 ? 1 : gap <= 21 ? 2 : gap <= 28 ? 3 : 4]++;
  if (!days.length) return { counts, median: null };
  days.sort((a, b) => a - b);
  const middle = Math.floor(days.length / 2);
  const median = days.length % 2 ? days[middle] : (days[middle - 1] + days[middle]) / 2;
  return { counts, median };
}

/** An attended session takes precedence over a further booking, so a client is counted just once. */
function followUp(visits: Visit[]): keyof FollowUp {
  if (visits.some(visit => visit.outcome === "attended")) return "attended";
  if (visits.some(visit => visit.outcome === "booked")) return "booked";
  return visits.length ? "unresolved" : "none";
}

/** Only the flag identifies an initial client. Period overlap measures attendance independently. */
export async function loadContinuityReport(
  zanda: ZandaResources, period: PracticePeriod,
): Promise<Result<ContinuityResponse>> {
  const { previousStart, start, end } = period;
  const until = shiftDateKey(end, reviewDaysAhead);
  const [comparison, following] = await Promise.all([
    zanda.appointments.list({ since: previousStart, until: end }),
    zanda.appointments.list({ since: shiftDateKey(end, 1), until }),
  ]);
  if (comparison.type === "failed") return comparison;
  const now = Date.now();
  const today = getPerthDateKey(new Date(now));
  const current = emptyPeriod();
  const previous = emptyPeriod();
  const groups = { initial: emptyGroup(), continuing: emptyGroup(), other: emptyGroup() };
  const after = following.type === "loaded" ? {
    initial: emptyOutcomes(), continuing: emptyOutcomes(), other: emptyOutcomes(), absent: emptyOutcomes(),
  } : null;
  const availableThrough = after ? until : end;
  const rows = following.type === "loaded" ? comparison.records.concat(following.records) : comparison.records;
  const clients = clientVisits(rows, period, current, previous, now);
  const intervals: number[] = [];
  let overlap = 0;
  for (const visits of clients.values()) {
    const held = visits.filter(visit => visit.outcome === "attended" && visit.date <= end);
    if (!held.length) continue;
    const prior = held.filter(visit => visit.date < start);
    const selected = held.slice(prior.length);
    countPeriod(previous, prior, visits, availableThrough, today);
    const outcome = followUp(visits.filter(visit => visit.date > end));
    if (!selected.length) {
      if (after) after.absent[outcome]++;
      continue;
    }
    if (prior.length) overlap++;
    const initial = countPeriod(current, selected, visits, availableThrough, today);
    const kind: ContinuityGroup = initial ? "initial" : prior.length ? "continuing" : "other";
    const group = groups[kind];
    group.clients++;
    group.sessions += selected.length;
    if (selected.length > 1) group.repeat++;
    if (after) after[kind][outcome]++;
    let last = prior[prior.length - 1];
    for (const visit of selected) {
      if (last) intervals.push((Date.parse(visit.date) - Date.parse(last.date)) / 86_400_000);
      last = visit;
    }
  }
  return {
    type: "loaded", report: { start, end, current, previous, overlap, groups, after, gaps: gapDistribution(intervals) },
  };
}
