import { daysBetween, getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import { bandIndex, median } from "../../../shared/statistics.ts";
import {
  retentionDays, trackedSessions, waitBands,
  type ContinuityResponse, type RetentionWindow, type ReturnStep, type StartMonth,
} from "../../../shared/zanda/continuity.ts";
import { historyMonths, type HistoryPeriod } from "../../../shared/zanda/continuityHistory.ts";
import { followUpDays } from "../../../shared/zanda/currentContinuity.ts";
import {
  isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes,
} from "../../../shared/zanda/session.ts";
import { soleClientId, type Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";
import { reportAppointments } from "./reportAppointments.ts";

type Visit = { date: string; outcome: "held" | "missed" | "unknown" | "booked" };
type Starts = Map<number, Visit[]>;
const longest = retentionDays[retentionDays.length - 1];

function visitOutcome({ fields }: Appointment, now: number): Visit["outcome"] | null {
  const state = fields.attendanceState;
  const { minutes, finish } = sessionTimes(fields);
  if (minutes < reviewMinimumMinutes || state === "Rescheduled") return null;
  if (state === "Cancelled" || state === "Late Cancellation" || state === "No Show") return "missed";
  if (finish > now) return "booked";
  return state === "Completed" ? "held" : "unknown";
}

/** Read in appointment order. A single profile can enter only at its first completed flag in the selection. */
function collectStarts(period: HistoryPeriod, now: number) {
  const starts: Starts = new Map();
  let unlinked = 0;
  let unresolvedStarts = 0;
  let lastStart = "";
  function add(records: Appointment[]) {
    for (const booking of records) {
      if (booking.personal) continue;
      const outcome = visitOutcome(booking, now);
      if (!outcome) continue;
      const { date, flag } = booking.fields;
      const initial = date <= period.end && isInitialAppointment(flag);
      if (initial && outcome === "unknown") unresolvedStarts++;
      const client = soleClientId(booking);
      if (!client) {
        if (outcome === "held") unlinked++;
        continue;
      }
      if (initial && outcome === "held" && !starts.has(client)) {
        starts.set(client, []);
        lastStart = date;
      }
      starts.get(client)?.push({ date, outcome });
    }
  }
  return { add, starts, get lastStart() { return lastStart; }, counts: () => ({ unlinked, unresolvedStarts }) };
}

function emptyStep(): ReturnStep {
  return { medianWait: null, waits: waitBands.map(() => 0).concat(0), interrupted: 0, resumed: 0 };
}

/** Count each gap once, even if multiple appointments were missed before a client returned. */
function recordPath(
  visits: Visit[], month: StartMonth, steps: ReturnStep[], waits: number[][], spans: number[],
) {
  let held = 0;
  let previous = visits[0].date;
  let missed = false;
  for (const { date, outcome } of visits) {
    if (outcome === "missed") {
      missed = true;
      continue;
    }
    if (held > 0 && held < trackedSessions) {
      const step = steps[held - 1];
      const gap = daysBetween(previous, date);
      waits[held - 1].push(gap);
      step.waits[bandIndex(gap, waitBands)]++;
      if (missed) {
        step.interrupted++;
        step.resumed++;
      }
    }
    if (held < trackedSessions) month.reached[held]++;
    held++;
    previous = date;
    missed = false;
  }
  if (missed && held < trackedSessions) steps[held - 1].interrupted++;
  if (held > 1) spans.push(daysBetween(visits[0].date, previous));
}

function retentionWindow(
  keys: string[], starts: Starts, days: number, through: string, today: string, diaryUnavailable: boolean,
): RetentionWindow {
  const months = keys.map(month => ({
    month, starts: 0, incomplete: 0, reached: Array<number>(trackedSessions).fill(0),
    recent: { returned: 0, booked: 0, waiting: 0, waitingSinceCutoff: 0, unknown: 0 },
  }));
  const steps = Array.from({ length: trackedSessions - 1 }, emptyStep);
  const waits = steps.map((): number[] => []);
  const spans: number[] = [];
  const missingDays = through < shiftDateKey(today, -1);
  for (const visits of starts.values()) {
    const first = visits[0].date;
    const month = months[keys.indexOf(first.slice(0, 7))];
    month.starts++;
    const deadline = shiftDateKey(first, days);
    // Open windows get a separate live snapshot. Bookings never count as attendance.
    if (deadline >= today) {
      const { recent } = month;
      const later = visits.slice(1);
      if (later.some(visit => visit.outcome === "held")) recent.returned++;
      else if (diaryUnavailable || missingDays || later.some(visit => visit.outcome === "unknown")) recent.unknown++;
      else if (later.some(visit => visit.outcome === "booked")) recent.booked++;
      else {
        recent.waiting++;
        if (daysBetween(first, today) >= followUpDays) recent.waitingSinceCutoff++;
      }
      continue;
    }
    const observed = visits.filter(visit => visit.date <= deadline);
    if (deadline > through || observed.some(visit => visit.outcome === "unknown" || visit.outcome === "booked")) {
      month.incomplete++;
      continue;
    }
    recordPath(observed, month, steps, waits, spans);
  }
  steps.forEach((step, index) => { step.medianWait = median(waits[index]); });
  return { days, months, steps, medianRepeatDays: median(spans) };
}

export async function loadContinuityReport(
  zanda: ZandaResources, period: HistoryPeriod,
): Promise<Result<ContinuityResponse>> {
  const { start, end } = period;
  const today = getPerthDateKey();
  const yesterday = shiftDateKey(today, -1);
  const main = await reportAppointments(zanda, start, end);
  if (main.type === "failed") return main;
  const cohort = collectStarts(period, Date.now());
  cohort.add(main.records);

  // Only read past the selection if a flagged start needs it. A failed extension must not
  // count against returns, or hide shorter windows already covered by the main read.
  const limit = cohort.lastStart ? shiftDateKey(cohort.lastStart, longest) : end;
  const until = limit < yesterday ? limit : yesterday;
  const later = until > end ? await reportAppointments(zanda, shiftDateKey(end, 1), until) : null;
  const through = later?.type === "loaded" ? until : end;
  if (later?.type === "loaded") cohort.add(later.records);

  const needDiary = limit >= today && through === yesterday && [...cohort.starts.values()].some(visits =>
    shiftDateKey(visits[0].date, longest) >= today && !visits.slice(1).some(visit => visit.outcome === "held"));
  const diary = needDiary ? await reportAppointments(zanda, today, shiftDateKey(today, reviewDaysAhead - 1)) : null;
  if (diary?.type === "loaded") cohort.add(diary.records);
  const diaryUnavailable = diary?.type === "failed";
  const keys = historyMonths(period);
  const windows = retentionDays.map(days => retentionWindow(keys, cohort.starts, days, through, today, diaryUnavailable));
  return {
    type: "loaded",
    report: {
      start, end, windows, asOf: today, through, ...cohort.counts(), followUpUnavailable: later?.type === "failed", diaryUnavailable,
    },
  };
}
