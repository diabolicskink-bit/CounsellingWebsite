import { getPerthDateKey, shiftDateKey } from "../../../shared/dates.ts";
import {
  historyMonths, milestoneDays, observationDays, type ContinuityHistoryResponse, type HistoryFigures,
  type HistoryIncome, type HistoryMonth, type HistoryPeriod, type Lifespan,
} from "../../../shared/zanda/continuityHistory.ts";
import {
  isInitialAppointment, reviewDaysAhead, reviewMinimumMinutes, sessionTimes, withdrawnAttendanceStates,
} from "../../../shared/zanda/session.ts";
import type { Appointment } from "../endpoints/appointments.ts";
import type { ZandaResources } from "../endpoints/index.ts";
import type { Result } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { readReportInvoices, sessionInvoices } from "./reportInvoices.ts";

const invoiceDeadlineMs = 25_000;
const day = (date: string) => Date.parse(date) / 86_400_000;
type Visit = { booking: Appointment; date: string; completed: boolean; initial: boolean };
type Bills = Map<Appointment, HistoryIncome[]>;

/** At most four parallel ranges per scan, each with its own pagination limit. */
function windows(since: string, until: string) {
  const ranges: DateRange[] = [];
  for (let start = since; start <= until; start = shiftDateKey(start, 120)) {
    const last = shiftDateKey(start, 119);
    ranges.push({ since: start, until: last < until ? last : until });
  }
  return ranges;
}

async function readVisits(zanda: ZandaResources, since: string, until: string): Promise<Result<{ visits: Visit[] }>> {
  const lists = await Promise.all(windows(since, until).map(range => zanda.appointments.list(range)));
  const visits: Visit[] = [];
  for (const list of lists) {
    if (list.type === "failed") return list;
    for (const booking of list.records) {
      const { date, attendanceState, flag } = booking.fields;
      if (booking.personal || withdrawnAttendanceStates.has(attendanceState) || attendanceState === "No Show") continue;
      const { minutes, finish } = sessionTimes(booking.fields);
      if (minutes < reviewMinimumMinutes || finish > Date.now()) continue;
      const completed = attendanceState === "Completed";
      visits.push({ booking, date, completed, initial: completed && isInitialAppointment(flag) });
    }
  }
  return { type: "loaded", visits };
}

function emptyFigures(): HistoryFigures {
  return { clients: 0, sessions: 0, initial: 0, invoiced: 0, unchecked: 0, withoutInvoice: 0 };
}

/** Each profile is counted once for the range, even if it attends in several months. */
function countActivity(
  period: HistoryPeriod, months: HistoryMonth[], totals: HistoryFigures, completed: Visit[], bills: Bills,
) {
  const selected = completed.filter(visit => visit.date >= period.start && visit.date <= period.end);
  const first = selected.find(visit => visit.initial);
  if (selected.length) totals.clients++;
  if (first) totals.initial++;
  totals.sessions += selected.length;
  for (const [index, row] of months.entries()) {
    const start = day(`${row.month}-01`);
    const end = index + 1 < months.length ? day(`${months[index + 1].month}-01`) - 1 : day(period.end);
    const atStart = completed.some(({ date }) => day(date) >= start - reviewDaysAhead && day(date) < start);
    const atEnd = completed.some(({ date }) => day(date) > end - reviewDaysAhead && day(date) <= end);
    if (atEnd) row.active++;
    else if (atStart) row.inactive++;
    const held = selected.filter(visit => visit.date.startsWith(row.month));
    if (!held.length) continue;
    row.clients++;
    row.sessions += held.length;
    if (held.some(visit => visit.initial)) row.initial++;
    else if (!atStart) row.returning++;
    for (const { booking } of held) bills.set(booking, [totals, row]);
  }
  return first;
}

function median(days: number[]) {
  if (!days.length) return null;
  days.sort((a, b) => a - b);
  const middle = Math.floor(days.length / 2);
  return days.length % 2 ? days[middle] : (days[middle - 1] + days[middle]) / 2;
}

function durations() {
  const spans: number[] = [];
  const repeats: number[] = [];
  return {
    count(span: number, repeat: boolean) {
      spans.push(span);
      if (repeat) repeats.push(span);
    },
    summary: () => ({ medianDays: median(spans), medianRepeatDays: median(repeats) }),
  };
}

/** A recent start cannot count against a return rate. Unknown attendance only affects windows containing it. */
function clientLifespan(
  starts: Visit[][], through: string, followUpUnavailable: boolean, bills: Bills,
): Lifespan {
  const firstMonths = durations();
  const toDate = durations();
  const result: Lifespan = {
    observed: 0, recent: 0, incomplete: 0, frequency: [0, 0, 0, 0, 0],
    milestones: milestoneDays.map(days => ({ days, eligible: 0, attended: 0 })),
    invoiced: 0, withoutInvoice: 0, unchecked: 0,
    medianDays: null, medianRepeatDays: null,
    toDate: { clients: 0, once: 0, medianDays: null, medianRepeatDays: null },
  };
  for (const visits of starts) {
    const start = day(visits[0].date);
    const available = day(through) - start;
    const year = visits.filter(visit => day(visit.date) <= start + 365);
    if ((!followUpUnavailable || available >= 365) && year.every(visit => visit.completed)) {
      result.toDate.clients++;
      if (year.length === 1) result.toDate.once++;
      toDate.count(day(year[year.length - 1].date) - start, year.length > 1);
    }
    for (const point of result.milestones) {
      if (available < point.days) continue;
      const end = start + point.days;
      const window = year.filter(visit => day(visit.date) > end - 30 && day(visit.date) <= end);
      if (window.some(visit => !visit.completed)) continue;
      point.eligible++;
      if (window.length) point.attended++;
    }
    const held = year.filter(visit => day(visit.date) <= start + observationDays);
    if ((followUpUnavailable && available < observationDays) || held.some(visit => !visit.completed)) {
      result.incomplete++;
    } else if (available < observationDays) {
      result.recent++;
    } else {
      result.observed++;
      const n = held.length;
      result.frequency[n === 1 ? 0 : n <= 3 ? 1 : n <= 6 ? 2 : n <= 10 ? 3 : 4]++;
      firstMonths.count(day(held[n - 1].date) - start, n > 1);
      for (const { booking } of held) bills.set(booking, [...(bills.get(booking) ?? []), result]);
    }
  }
  Object.assign(result, firstMonths.summary());
  Object.assign(result.toDate, toDate.summary());
  return result;
}

/** Reuse the Practice invoice checks and allocate each session only to the groups that include it. */
async function addIncome(
  zanda: ZandaResources, period: HistoryPeriod, bills: Bills, completed: Appointment[], deadline: number,
) {
  const bookings = [...bills.keys()];
  const last = bookings.reduce((last, { fields }) => fields.date > last ? fields.date : last, period.end);
  const invoices = await readReportInvoices(zanda, windows(period.start, last), bookings, deadline);
  for (const { booking, linked, unchecked } of sessionInvoices(completed, invoices)) {
    for (const target of bills.get(booking) ?? []) {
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
  const main = await readVisits(zanda, shiftDateKey(start, -reviewDaysAhead), end);
  if (main.type === "failed") return main;

  // A lookback establishes opening caseload. Only flagged starts need observations after the selected dates.
  const flagged = new Set<number>();
  let limit = end;
  for (const { booking, date, initial } of main.visits) {
    const client = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
    if (initial && date >= start && client && !flagged.has(client)) {
      flagged.add(client);
      limit = shiftDateKey(date, 365);
    }
  }
  const until = limit < yesterday ? limit : yesterday;
  const later = until > end ? await readVisits(zanda, shiftDateKey(end, 1), until) : null;
  const followUpUnavailable = later?.type === "failed";
  const through = later?.type === "loaded" ? until : end;
  const clients = new Map<number, Visit[]>();
  const seen = new Set<number>();
  const completed: Appointment[] = [];
  let unlinked = 0, unresolved = 0;
  for (const visit of later?.type === "loaded" ? main.visits.concat(later.visits) : main.visits) {
    const { booking, date } = visit;
    if (booking.id && seen.has(booking.id)) continue;
    if (booking.id) seen.add(booking.id);
    if (visit.completed) completed.push(booking);
    const client = booking.clientIds.length === 1 ? booking.clientIds[0] : null;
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
  const bills: Bills = new Map();
  const starts: Visit[][] = [];
  for (const visits of clients.values()) {
    const first = countActivity(period, months, totals, visits.filter(v => v.completed), bills);
    if (first) starts.push(visits.slice(visits.indexOf(first)));
  }
  const lifespan = clientLifespan(starts, through, followUpUnavailable, bills);
  await addIncome(zanda, period, bills, completed, deadline);
  return {
    type: "loaded", report: { start, end, months, totals, unlinked, unresolved, through, followUpUnavailable, lifespan },
  };
}
