import { getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import { bandIndex, median } from "../../../shared/statistics.ts";
import {
  historyMonths, lifespanDays, milestoneDays, milestoneWindowDays, observationDays, visitBands,
  type ContinuityHistoryResponse, type HistoryFigures, type HistoryIncome, type HistoryMonth, type HistoryPeriod,
  type Lifespan,
} from "../../../shared/zanda/continuityHistory.ts";
import {
  isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";
import { soleClientId, type Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { readReportInvoices, sessionInvoices } from "./reportInvoices.ts";

const invoiceDeadlineMs = 25_000;
const scanWindowDays = 120;

/** Days since the epoch, so date keys compare and subtract as whole numbers. */
const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

type Visit = { booking: Appointment; client: number | null; date: string; completed: boolean; initial: boolean };
/** The income totals that each completed session's fees belong to. */
type FeeTargets = Map<Appointment, HistoryIncome[]>;

/** Up to 120 days each, so every read keeps its own pagination limit. */
function scanWindows(since: string, until: string) {
  const windows: DateRange[] = [];
  for (let start = since; start <= until; start = shiftDateKey(start, scanWindowDays)) {
    const last = shiftDateKey(start, scanWindowDays - 1);
    windows.push({ since: start, until: last < until ? last : until });
  }
  return windows;
}

/** Ended client sessions of 30 minutes or more that were held or still await an outcome. */
async function readVisits(zanda: ZandaResources, since: string, until: string): Promise<Result<{ visits: Visit[] }>> {
  const lists = await Promise.all(scanWindows(since, until).map(range => zanda.appointments.list(range)));
  const now = Date.now();
  const visits: Visit[] = [];
  for (const list of lists) {
    if (list.type === "failed") return list;
    for (const booking of list.records) {
      const { date, attendanceState, flag } = booking.fields;
      if (booking.personal || withdrawnAttendanceStates.has(attendanceState) || attendanceState === "No Show") continue;
      const { minutes, finish } = sessionTimes(booking.fields);
      if (minutes < reviewMinimumMinutes || finish > now) continue;
      const completed = attendanceState === "Completed";
      visits.push({ booking, client: soleClientId(booking), date, completed, initial: completed && isInitialAppointment(flag) });
    }
  }
  return { type: "loaded", visits };
}

function emptyFigures(): HistoryFigures {
  return { clients: 0, sessions: 0, initial: 0, invoiced: 0, unchecked: 0, withoutInvoice: 0 };
}

/** Each profile is counted once for the range, even if it attends in several months. */
function countActivity(
  period: HistoryPeriod, months: HistoryMonth[], totals: HistoryFigures, completed: Visit[], feeTargets: FeeTargets,
) {
  const selected = completed.filter(visit => visit.date >= period.start && visit.date <= period.end);
  const first = selected.find(visit => visit.initial);
  if (selected.length) totals.clients++;
  if (first) totals.initial++;
  totals.sessions += selected.length;
  for (const [index, row] of months.entries()) {
    const start = dayNumber(`${row.month}-01`);
    const next = months[index + 1];
    const end = next ? dayNumber(`${next.month}-01`) - 1 : dayNumber(period.end);
    const seenWithin = (from: number, to: number) => completed.some(({ date }) => dayNumber(date) > from && dayNumber(date) <= to);
    const activeAtStart = seenWithin(start - 1 - reviewDaysAhead, start - 1);
    if (seenWithin(end - reviewDaysAhead, end)) row.active++;
    else if (activeAtStart) row.inactive++;
    const held = selected.filter(visit => visit.date.startsWith(row.month));
    if (!held.length) continue;
    row.clients++;
    row.sessions += held.length;
    if (held.some(visit => visit.initial)) row.initial++;
    else if (!activeAtStart) row.returning++;
    for (const { booking } of held) feeTargets.set(booking, [totals, row]);
  }
  return first;
}

/** Collects first-to-last spans and reports their medians, overall and for clients who returned. */
function spanMedians() {
  const spans: number[] = [];
  const repeats: number[] = [];
  return {
    add(span: number, returned: boolean) {
      spans.push(span);
      if (returned) repeats.push(span);
    },
    medians: () => ({ medianDays: median(spans), medianRepeatDays: median(repeats) }),
  };
}

/** A recent start cannot count against a return rate. Unknown attendance only affects windows containing it. */
function clientLifespan(
  starts: Visit[][], through: string, followUpUnavailable: boolean, feeTargets: FeeTargets,
): Lifespan {
  const observedSpans = spanMedians();
  const toDateSpans = spanMedians();
  const result: Lifespan = {
    observed: 0, recent: 0, incomplete: 0, frequency: [0, 0, 0, 0, 0],
    milestones: milestoneDays.map(days => ({ days, eligible: 0, attended: 0 })),
    invoiced: 0, withoutInvoice: 0, unchecked: 0,
    medianDays: null, medianRepeatDays: null,
    toDate: { clients: 0, once: 0, medianDays: null, medianRepeatDays: null },
  };
  for (const visits of starts) {
    const start = dayNumber(visits[0].date);
    const available = dayNumber(through) - start;
    const followed = visits.filter(visit => dayNumber(visit.date) <= start + lifespanDays);
    if ((!followUpUnavailable || available >= lifespanDays) && followed.every(visit => visit.completed)) {
      result.toDate.clients++;
      if (followed.length === 1) result.toDate.once++;
      toDateSpans.add(dayNumber(followed.at(-1)!.date) - start, followed.length > 1);
    }
    for (const point of result.milestones) {
      if (available < point.days) continue;
      const end = start + point.days;
      const window = followed.filter(visit => dayNumber(visit.date) > end - milestoneWindowDays && dayNumber(visit.date) <= end);
      if (window.some(visit => !visit.completed)) continue;
      point.eligible++;
      if (window.length) point.attended++;
    }
    const observed = followed.filter(visit => dayNumber(visit.date) <= start + observationDays);
    if ((followUpUnavailable && available < observationDays) || observed.some(visit => !visit.completed)) {
      result.incomplete++;
    } else if (available < observationDays) {
      result.recent++;
    } else {
      result.observed++;
      result.frequency[bandIndex(observed.length, visitBands)]++;
      observedSpans.add(dayNumber(observed.at(-1)!.date) - start, observed.length > 1);
      for (const { booking } of observed) feeTargets.set(booking, [...(feeTargets.get(booking) ?? []), result]);
    }
  }
  Object.assign(result, observedSpans.medians());
  Object.assign(result.toDate, toDateSpans.medians());
  return result;
}

/** Reuse the Practice invoice checks and allocate each session only to the totals that include it. */
async function addIncome(
  zanda: ZandaResources, period: HistoryPeriod, feeTargets: FeeTargets, completed: Appointment[], deadline: number,
) {
  const billed = [...feeTargets.keys()];
  let scanUntil = period.end;
  for (const { fields } of billed) if (fields.date > scanUntil) scanUntil = fields.date;
  const invoices = await readReportInvoices(zanda, scanWindows(period.start, scanUntil), billed, deadline);
  for (const { booking, linked, unchecked } of sessionInvoices(completed, invoices)) {
    for (const target of feeTargets.get(booking) ?? []) {
      if (unchecked) {
        target.unchecked++;
        target.invoiced = null;
      } else if (!linked.length) {
        target.withoutInvoice++;
      } else if (target.invoiced !== null) {
        for (const { charges } of linked) target.invoiced += charges;
      }
    }
  }
}

export async function loadContinuityHistory(
  zanda: ZandaResources, period: HistoryPeriod,
): Promise<Result<ContinuityHistoryResponse>> {
  const deadline = Date.now() + invoiceDeadlineMs;
  const { start, end } = period;
  const yesterday = shiftDateKey(getPerthDateKey(), -1);
  // A 42-day lookback establishes the opening caseload.
  const main = await readVisits(zanda, shiftDateKey(start, -reviewDaysAhead), end);
  if (main.type === "failed") return main;

  // Only flagged starts need observations after the selected dates. Visits arrive in date order,
  // so the latest of the clients' first flagged starts sets how far to read.
  const flagged = new Set<number>();
  let limit = end;
  for (const { client, date, initial } of main.visits) {
    if (initial && date >= start && client && !flagged.has(client)) {
      flagged.add(client);
      limit = shiftDateKey(date, lifespanDays);
    }
  }
  const until = limit < yesterday ? limit : yesterday;
  const later = until > end ? await readVisits(zanda, shiftDateKey(end, 1), until) : null;
  const followUpUnavailable = later?.type === "failed";
  const through = later?.type === "loaded" ? until : end;

  const clients = new Map<number, Visit[]>();
  const completed: Appointment[] = [];
  let unlinked = 0;
  let unresolved = 0;
  for (const visit of later?.type === "loaded" ? main.visits.concat(later.visits) : main.visits) {
    const { booking, client, date } = visit;
    if (visit.completed) completed.push(booking);
    if (date >= start && date <= end) {
      if (!visit.completed) unresolved++;
      else if (!client) unlinked++;
    }
    if (!client) continue;
    const visits = clients.get(client) ?? [];
    visits.push(visit);
    clients.set(client, visits);
  }

  const months = historyMonths(period).map(month => ({ ...emptyFigures(), month, active: 0, returning: 0, inactive: 0 }));
  const totals = emptyFigures();
  const feeTargets: FeeTargets = new Map();
  const starts: Visit[][] = [];
  for (const visits of clients.values()) {
    const first = countActivity(period, months, totals, visits.filter(visit => visit.completed), feeTargets);
    if (first) starts.push(visits.slice(visits.indexOf(first)));
  }
  const lifespan = clientLifespan(starts, through, followUpUnavailable, feeTargets);
  await addIncome(zanda, period, feeTargets, completed, deadline);
  return {
    type: "loaded", report: { start, end, months, totals, unlinked, unresolved, through, followUpUnavailable, lifespan },
  };
}
