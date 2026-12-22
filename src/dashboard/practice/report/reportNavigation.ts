import { isDateKey, shiftDateKey } from "../../../shared/dates.ts";
import { practicePeriod } from "../../../shared/practicePeriod.ts";
import { historyPeriod } from "../../../shared/zanda/api.ts";
import { maxHistoryMonths, type HistoryPeriod } from "../../../shared/zanda/continuityHistory.ts";
import { shiftMonthKey } from "../../format.ts";

export function reportView(params: URLSearchParams) {
  const view = params.get("view");
  return view === "retention" || view === "history" ? view : "summary";
}

type ReportSelection = {
  view?: ReturnType<typeof reportView>;
  start?: string;
  end?: string;
  from?: string;
  to?: string;
  days?: string;
  trend?: string;
  metric?: string;
  month?: string;
};

/** The two calendars are independent. A link can target a specific month without losing the other selection. */
export function reportSearch(params: URLSearchParams, changes: ReportSelection) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) next.set(key, value);
  return next.toString();
}

/** A month always runs to its last day or yesterday in Perth, whichever is earlier. */
export function monthRange(from: string, to: string, today: string): HistoryPeriod | null {
  if (!isDateKey(`${from}-01`) || !isDateKey(`${to}-01`) || `${to}-01` >= today) return null;
  const next = `${shiftMonthKey(to, 1)}-01`;
  return historyPeriod(`${from}-01`, shiftDateKey(next < today ? next : today, -1), today);
}

export function reportPeriods(params: URLSearchParams, today: string) {
  const yesterday = shiftDateKey(today, -1);
  const latest = yesterday.slice(0, 7);
  const period = practicePeriod(params.get("start"), params.get("end"), today)
    ?? practicePeriod(shiftDateKey(today, -28), yesterday, today)!;
  const from = params.get("from");
  const to = params.get("to");
  // A saved month-to-date selection can end before yesterday after a Perth date change.
  const selected = from?.endsWith("-01") && isDateKey(to) && to < today
    ? monthRange(from.slice(0, -3), to.slice(0, 7), today) : null;
  const history = selected ?? { start: `${shiftMonthKey(latest, 1 - maxHistoryMonths)}-01`, end: yesterday };
  return { period, history, today };
}
