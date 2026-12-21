import { daysBetween, isDateKey, shiftDateKey } from "./dates.ts";

export const maxPracticeDays = 92;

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
  const days = daysBetween(start, end) + 1;
  if (days > maxPracticeDays) return null;
  const previousStart = shiftDateKey(start, -days);
  if (!isDateKey(previousStart)) return null;
  return { start, end, days, previousStart, previousEnd: shiftDateKey(start, -1) };
}
