import { isDateKey, shiftDateKey } from "../dates.ts";
import { sum } from "../statistics.ts";
import { isCount, isRecord } from "./validation.ts";

export type HistoryPeriod = { start: string; end: string };
export const maxHistoryMonths = 12;
/** Frequency, span and fee measures need this many complete days after a flagged start. */
export const observationDays = 90;
/** The longest a flagged start is followed. */
export const lifespanDays = 365;
export const milestoneDays = [30, 60, 90, 180, lifespanDays] as const;
/** Each milestone checks attendance over this many days ending on it. */
export const milestoneWindowDays = 30;
/** Upper bounds of the visit bands for the first 90 days: 1, 2–3, 4–6, 7–10 and 11 or more. */
export const visitBands = [1, 3, 6, 10] as const;

/** Amounts are session-linked cents. An unreadable invoice suppresses the affected totals. */
export type HistoryIncome = {
  invoiced: number | null;
  withoutInvoice: number;
  unchecked: number;
};
export type HistoryFigures = HistoryIncome & { clients: number; initial: number; sessions: number };
export type HistoryMonth = HistoryFigures & {
  month: string;
  /** Active immediately before the month, and at the end of the selected days in this month. */
  opening: number;
  active: number;
  returning: number;
  inactive: number;
};

/** Initial flags can recur on already-active profiles. Only changes in the active group count here. */
export function caseloadMovement(row: Pick<HistoryMonth, "active" | "opening" | "inactive" | "returning">) {
  const net = row.active - row.opening;
  const joined = net + row.inactive;
  return { net, joined, flagged: joined - row.returning };
}
type Duration = { medianDays: number | null; medianRepeatDays: number | null };

/** The frequency and money measures use only clients with 90 complete days after a flagged start. */
export type Lifespan = HistoryIncome & Duration & {
  observed: number;
  recent: number;
  incomplete: number;
  /** One, two to three, four to six, seven to ten, eleven or more sessions. */
  frequency: [number, number, number, number, number];
  /** Each point measures attendance in the 30 days ending on the indicated day after the start. */
  milestones: { days: number; eligible: number; attended: number }[];
  toDate: Duration & { clients: number; once: number };
};
export type ContinuityHistory = HistoryPeriod & {
  months: HistoryMonth[];
  totals: HistoryFigures;
  unlinked: number;
  unresolved: number;
  through: string;
  followUpUnavailable: boolean;
  lifespan: Lifespan;
};
export type ContinuityHistoryResponse = { report: ContinuityHistory };

export function historyMonths({ start, end }: HistoryPeriod) {
  const months: string[] = [];
  const first = new Date(start);
  first.setUTCDate(1);
  while (first.getTime() <= Date.parse(end)) {
    months.push(first.toISOString().slice(0, 7));
    first.setUTCMonth(first.getUTCMonth() + 1);
  }
  return months;
}

function isIncome(value: Record<string, unknown>): value is Record<string, unknown> & HistoryIncome {
  return isCount(value.withoutInvoice) && isCount(value.unchecked)
    && (value.unchecked ? value.invoiced === null : Number.isSafeInteger(value.invoiced));
}

function isFigures(value: unknown): value is HistoryFigures {
  return isRecord(value) && isIncome(value) && isCount(value.clients) && isCount(value.initial)
    && isCount(value.sessions) && value.initial <= value.clients && value.clients <= value.sessions
    && value.withoutInvoice + value.unchecked <= value.sessions;
}

function isDuration(value: unknown, clients: number, once: number, limit: number) {
  const isMedian = (days: unknown, count: number) => count
    ? typeof days === "number" && days >= 0 && days <= limit : days === null;
  return isRecord(value) && isMedian(value.medianDays, clients) && isMedian(value.medianRepeatDays, clients - once);
}

function isLifespan(value: unknown, starts: number): value is Lifespan {
  if (!isRecord(value) || !isIncome(value)) return false;
  const { observed, recent, incomplete, frequency, milestones, toDate } = value;
  return isCount(observed) && isCount(recent) && isCount(incomplete) && observed + recent + incomplete === starts
    && Array.isArray(frequency) && frequency.length === visitBands.length + 1 && frequency.every(isCount)
    && sum(frequency) === observed && isDuration(value, observed, frequency[0], observationDays)
    && isRecord(toDate) && isCount(toDate.clients) && toDate.clients <= starts && isCount(toDate.once)
    && toDate.once <= toDate.clients && isDuration(toDate, toDate.clients, toDate.once, lifespanDays)
    && Array.isArray(milestones) && milestones.length === milestoneDays.length
    && milestones.every((point, i) => isRecord(point) && point.days === milestoneDays[i]
      && isCount(point.eligible) && point.eligible <= starts && isCount(point.attended) && point.attended <= point.eligible);
}

function isMonth(value: unknown): value is HistoryMonth {
  if (!isRecord(value)) return false;
  const { active, opening, inactive, returning } = value;
  if (!isFigures(value) || !isCount(active) || !isCount(opening) || !isCount(inactive)
    || !isCount(returning) || inactive > opening || active < value.clients || returning + value.initial > value.clients) return false;
  const { flagged } = caseloadMovement({ active, opening, inactive, returning });
  return flagged >= 0 && flagged <= value.initial;
}

function isHistory(report: unknown, start: string, end: string): report is ContinuityHistory {
  if (!isRecord(report) || !isDateKey(start) || !isDateKey(end) || start > end || report.start !== start || report.end !== end
    || !isDateKey(report.through) || report.through < end || report.through > shiftDateKey(end, lifespanDays)
    || typeof report.followUpUnavailable !== "boolean" || (report.followUpUnavailable && report.through !== end)
    || !isCount(report.unlinked) || !isCount(report.unresolved)) return false;
  const { months, totals, lifespan } = report;
  if (!isFigures(totals) || !isLifespan(lifespan, totals.initial)
    || !Array.isArray(months) || months.length > maxHistoryMonths || !months.every(isMonth)) return false;
  const keys = historyMonths({ start, end });
  return months.length === keys.length
    && months.every((row, i) => row.month === keys[i] && row.clients <= totals.clients && row.initial <= totals.initial
      && (i === 0 || row.opening === months[i - 1].active))
    && totals.clients <= sum(months.map(row => row.clients))
    && totals.initial <= sum(months.map(row => row.initial))
    && (["sessions", "withoutInvoice", "unchecked", "invoiced"] as const)
      .every(key => totals[key] === null || totals[key] === sum(months.map(row => row[key] ?? 0)));
}

export function readContinuityHistory(body: unknown, start: string, end: string): ContinuityHistory | undefined {
  return isRecord(body) && isHistory(body.report, start, end) ? body.report : undefined;
}
