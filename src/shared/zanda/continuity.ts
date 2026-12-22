import { isDateKey } from "../dates.ts";
import { bandIndex, sum } from "../statistics.ts";
import { historyMonths, observationDays, type HistoryPeriod } from "./continuityHistory.ts";
import { isCount, isRecord } from "./validation.ts";

export const retentionDays = [28, observationDays, 180] as const;
export const trackedSessions = 6;
export const waitBands = [7, 14, 28, 42, observationDays] as const;

type Recent = { returned: number; booked: number; waiting: number; waitingSinceCutoff: number; unknown: number };

export type StartMonth = {
  month: string;
  starts: number;
  recent: Recent;
  incomplete: number;
  /** Clients reaching at least one, two, … six completed sessions by the same deadline. */
  reached: number[];
};

export type ReturnStep = {
  medianWait: number | null;
  waits: number[];
  /** Clients with at least one cancellation or no-show before the next session or the deadline. */
  interrupted: number;
  resumed: number;
};

export type RetentionWindow = {
  days: number;
  months: StartMonth[];
  steps: ReturnStep[];
  medianRepeatDays: number | null;
};

export type ContinuityReport = HistoryPeriod & {
  windows: RetentionWindow[];
  asOf: string;
  through: string;
  unlinked: number;
  unresolvedStarts: number;
  followUpUnavailable: boolean;
  diaryUnavailable: boolean;
};
export type ContinuityResponse = { report: ContinuityReport };

export function recentCount({ returned, booked, waiting, unknown }: Recent) {
  return returned + booked + waiting + unknown;
}

export function retentionTotals(months: StartMonth[]) {
  const recentSum = (field: keyof Recent) => sum(months.map(month => month.recent[field]));
  return {
    starts: sum(months.map(month => month.starts)),
    recent: {
      returned: recentSum("returned"), booked: recentSum("booked"), waiting: recentSum("waiting"),
      waitingSinceCutoff: recentSum("waitingSinceCutoff"), unknown: recentSum("unknown"),
    },
    incomplete: sum(months.map(month => month.incomplete)),
    reached: Array.from({ length: trackedSessions }, (_, i) => sum(months.map(month => month.reached[i]))),
  };
}

/** Use one cohort for every checkpoint. A shorter window on its own can include newer clients. */
export function secondVisitsByDay({ days, steps }: RetentionWindow) {
  const { waits } = steps[0];
  return retentionDays.filter(day => day <= days).map(day => ({
    day, count: sum(waits.slice(0, bandIndex(day, waitBands) + 1)),
  }));
}

function isRecent(value: unknown): value is Recent {
  return isRecord(value) && isCount(value.returned) && isCount(value.booked) && isCount(value.unknown)
    && isCount(value.waiting) && isCount(value.waitingSinceCutoff) && value.waitingSinceCutoff <= value.waiting;
}

function isMonth(value: unknown, month: string): value is StartMonth {
  if (!isRecord(value) || value.month !== month) return false;
  const { starts, recent, incomplete, reached } = value;
  return isCount(starts) && isRecent(recent) && isCount(incomplete)
    && Array.isArray(reached) && reached.length === trackedSessions
    && reached.every((count, i) => isCount(count) && (!i || count <= reached[i - 1]))
    && reached[0] + recentCount(recent) + incomplete === starts;
}

function validMedian(value: unknown, count: number, days: number) {
  return count ? typeof value === "number" && value >= 0 && value <= days : value === null;
}

function isWindow(value: unknown, days: number, keys: string[]): value is RetentionWindow {
  if (!isRecord(value) || value.days !== days) return false;
  const { months, steps } = value;
  if (!Array.isArray(months) || months.length !== keys.length || !months.every((item, i) => isMonth(item, keys[i]))) return false;
  const total = retentionTotals(months);
  return validMedian(value.medianRepeatDays, total.reached[1], days)
    && Array.isArray(steps) && steps.length === trackedSessions - 1 && steps.every((step, i) => {
      const next = total.reached[i + 1];
      return isRecord(step) && validMedian(step.medianWait, next, days)
        && Array.isArray(step.waits) && step.waits.length === waitBands.length + 1
        && step.waits.every(isCount) && sum(step.waits) === next
        && step.waits.slice(bandIndex(days, waitBands) + 1).every(count => count === 0)
        && isCount(step.interrupted) && isCount(step.resumed)
        && step.resumed <= next && step.resumed <= step.interrupted
        && step.interrupted - step.resumed <= total.reached[i] - next;
    });
}

function isReport(value: unknown, period: HistoryPeriod): value is ContinuityReport {
  if (!isRecord(value) || value.start !== period.start || value.end !== period.end
    || !isDateKey(value.asOf) || !isDateKey(value.through) || value.through < period.end || value.through >= value.asOf
    || typeof value.followUpUnavailable !== "boolean" || typeof value.diaryUnavailable !== "boolean"
    || !isCount(value.unlinked) || !isCount(value.unresolvedStarts)) return false;
  const keys = historyMonths(period);
  const { windows } = value;
  return Array.isArray(windows) && windows.length === retentionDays.length
    && windows.every((row, i) => isWindow(row, retentionDays[i], keys)
      && row.months.every((month, index) => month.starts === windows[0].months[index].starts));
}

export function readContinuityReport(body: unknown, start: string, end: string): ContinuityReport | undefined {
  if (!isRecord(body) || !isDateKey(start) || !isDateKey(end) || start > end
    || !isReport(body.report, { start, end })) return;
  return body.report;
}
