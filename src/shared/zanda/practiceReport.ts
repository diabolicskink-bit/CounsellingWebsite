import { isDateKey } from "../dates.ts";
import { maxPracticeDays } from "../practicePeriod.ts";
import { isCount, isRecord } from "./validation.ts";

export const sessionTypes = ["individual", "couples", "other"] as const;
export type SessionType = typeof sessionTypes[number];

/** Dollars stay in whole cents. Only verified invoice links contribute to the amounts. */
export type SessionFigures = {
  held: number;
  minutes: number;
  invoiced: number;
  paid: number;
  owing: number;
  credit: number;
  withoutInvoice: number;
  unchecked: number;
};

/** One entry per Perth date, oldest first. Null distinguishes a failed read from zero activity. */
export type PracticeDay = {
  held: number;
  minutes: number;
  missed: number;
  invoiced: number | null;
  received: number | null;
};

export type PracticeTotals = {
  days: PracticeDay[];
  mix: Record<SessionType, SessionFigures>;
  clients: { once: number; twice: number; more: number; initial: number; unlinked: number };
  short: number;
  late: number;
  noShows: number;
  cancelled: number;
  unresolved: number;
  missedMinutes: number;
  fromProfile: number;
};

export type PracticeReport = {
  start: string;
  end: string;
  current: PracticeTotals;
  previous: PracticeTotals;
  continuing: number;
};

export type PracticeResponse = { report: PracticeReport };

function isFigures(value: unknown): value is SessionFigures {
  if (!isRecord(value)) return false;
  const { held, minutes, invoiced, paid, owing, credit, withoutInvoice, unchecked } = value;
  return [held, minutes, withoutInvoice, unchecked].every(isCount)
    && typeof invoiced === "number" && typeof paid === "number"
    && Number.isSafeInteger(invoiced) && Number.isSafeInteger(paid)
    && isCount(owing) && isCount(credit) && invoiced - paid === owing - credit;
}

function isDay(value: unknown): value is PracticeDay {
  return isRecord(value) && [value.held, value.minutes, value.missed].every(isCount)
    && (value.invoiced === null || Number.isSafeInteger(value.invoiced))
    && (value.received === null || Number.isSafeInteger(value.received));
}

function isTotals(value: unknown, length: number): value is PracticeTotals {
  if (!isRecord(value) || !isRecord(value.mix) || !isRecord(value.clients)) return false;
  const { days, mix, clients } = value;
  if (!Array.isArray(days) || days.length !== length || !days.every(isDay)) return false;
  if (!isCount(clients.once) || !isCount(clients.twice) || !isCount(clients.more) || !isCount(clients.initial)
    || clients.initial > clients.once + clients.twice + clients.more) return false;
  if (![clients.unlinked, value.short, value.late, value.noShows,
    value.cancelled, value.unresolved, value.missedMinutes, value.fromProfile].every(isCount)) return false;
  const groups = sessionTypes.map(type => mix[type]);
  if (!groups.every(isFigures)) return false;
  return groups.reduce((sum, row) => sum + row.held, 0) === days.reduce((sum, day) => sum + day.held, 0)
    && groups.reduce((sum, row) => sum + row.minutes, 0) === days.reduce((sum, day) => sum + day.minutes, 0)
    && (days.some(day => day.invoiced === null)
      ? groups.some(row => row.unchecked > 0)
      : groups.every(row => row.unchecked === 0)
        && groups.reduce((sum, row) => sum + row.invoiced, 0) === days.reduce((sum, day) => sum + (day.invoiced ?? 0), 0));
}

export function readPracticeReport(body: unknown, start: string, end: string): PracticeReport | undefined {
  if (!isRecord(body) || !isRecord(body.report) || !isDateKey(start) || !isDateKey(end)) return;
  const length = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  const { current, previous, continuing } = body.report;
  if (length < 1 || length > maxPracticeDays || body.report.start !== start || body.report.end !== end
    || !isTotals(current, length) || !isTotals(previous, length) || !isCount(continuing)) return;
  return { start, end, current, previous, continuing };
}
