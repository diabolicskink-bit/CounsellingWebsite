import { isDateKey } from "./dates.ts";

export const maxPracticeDays = 92;
const day = 86_400_000;

export type PracticePeriod = {
  start: string;
  end: string;
  days: number;
  previousStart: string;
  previousEnd: string;
};

/** Compare complete Perth calendar days with the same number of days immediately before them. */
export function practicePeriod(start: unknown, end: unknown, today: string): PracticePeriod | null {
  if (!isDateKey(start) || !isDateKey(end) || start > end || end >= today) return null;
  const first = Date.parse(start);
  const days = (Date.parse(end) - first) / day + 1;
  if (days > maxPracticeDays) return null;
  const previousStart = new Date(first - days * day).toISOString().slice(0, 10);
  const previousEnd = new Date(first - day).toISOString().slice(0, 10);
  if (!isDateKey(previousStart)) return null;
  return { start, end, days, previousStart, previousEnd };
}
