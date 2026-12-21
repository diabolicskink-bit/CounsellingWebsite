import { isDateKey, shiftDateKey } from "../dates.ts";
import { isCount, isRecord } from "./validation.ts";

export type HistoryPeriod = { start: string; end: string };
export const observationDays = 90;
export const milestoneDays = [30, 60, 90, 180, 365] as const;

/** Amounts are session-linked cents. An unreadable invoice suppresses the affected totals. */
export type HistoryIncome = {
  invoiced: number | null;
  withoutInvoice: number;
  unchecked: number;
};
export type HistoryFigures = HistoryIncome & { clients: number; initial: number; sessions: number };
export type HistoryMonth = HistoryFigures & { month: string; active: number; returning: number; inactive: number };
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
  const median = (n: unknown, count: number) => count
    ? typeof n === "number" && n >= 0 && n <= limit : n === null;
  return isRecord(value) && median(value.medianDays, clients) && median(value.medianRepeatDays, clients - once);
}

function isLifespan(value: unknown, starts: number): value is Lifespan {
  if (!isRecord(value) || !isIncome(value)) return false;
  const { observed, recent, incomplete, frequency, milestones, toDate } = value;
  return isCount(observed) && isCount(recent) && isCount(incomplete) && observed + recent + incomplete === starts
    && Array.isArray(frequency) && frequency.length === 5 && frequency.every(isCount)
    && frequency.reduce((sum, n) => sum + n, 0) === observed && isDuration(value, observed, frequency[0], observationDays)
    && isRecord(toDate) && isCount(toDate.clients) && toDate.clients <= starts && isCount(toDate.once)
    && toDate.once <= toDate.clients && isDuration(toDate, toDate.clients, toDate.once, 365)
    && Array.isArray(milestones) && milestones.length === milestoneDays.length
    && milestones.every((point, i) => isRecord(point) && point.days === milestoneDays[i]
      && isCount(point.eligible) && point.eligible <= starts && isCount(point.attended) && point.attended <= point.eligible);
}

function isMonth(value: unknown): value is HistoryMonth {
  if (!isRecord(value)) return false;
  const { active, inactive, returning } = value;
  return isFigures(value) && isCount(active) && active >= value.clients
    && isCount(returning) && returning + value.initial <= value.clients && isCount(inactive);
}

function isHistory(report: unknown, start: string, end: string): report is ContinuityHistory {
  if (!isRecord(report) || !isDateKey(start) || !isDateKey(end) || start > end || report.start !== start || report.end !== end
    || !isDateKey(report.through) || report.through < end || report.through > shiftDateKey(end, 365)
    || typeof report.followUpUnavailable !== "boolean" || (report.followUpUnavailable && report.through !== end)
    || !isCount(report.unlinked) || !isCount(report.unresolved)) return false;
  const { months, totals, lifespan } = report;
  if (!isFigures(totals) || !isLifespan(lifespan, totals.initial)
    || !Array.isArray(months) || months.length > 12 || !months.every(isMonth)) return false;
  const keys = historyMonths({ start, end });
  return months.length === keys.length
    && months.every((row, i) => row.month === keys[i] && row.clients <= totals.clients && row.initial <= totals.initial)
    && totals.clients <= months.reduce((sum, row) => sum + row.clients, 0)
    && totals.initial <= months.reduce((sum, row) => sum + row.initial, 0)
    && (["sessions", "withoutInvoice", "unchecked", "invoiced"] as const)
      .every(key => totals[key] === null || totals[key] === months.reduce((sum, row) => sum + (row[key] ?? 0), 0));
}

export function readContinuityHistory(body: unknown, start: string, end: string): ContinuityHistory | undefined {
  return isRecord(body) && isHistory(body.report, start, end) ? body.report : undefined;
}
