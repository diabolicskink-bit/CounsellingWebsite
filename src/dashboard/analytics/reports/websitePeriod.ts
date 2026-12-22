import { privateRoutePaths as paths } from "../../../app/routes.ts";
import { daysBetween, isDateKey, isMonthKey, shiftDateKey } from "../../../shared/dates.ts";
import { shiftMonthKey } from "../../format.ts";

export function websiteRange(start: unknown, end: unknown, today: string) {
  return isDateKey(start) && isDateKey(end) && end <= today && start <= end && daysBetween(start, end) < 366
    ? { start, end } : null;
}

/** Carry only dates and the bot setting. Never forward an expanded visit, visitor or event ID. */
export function websiteLink(path: string, params: URLSearchParams, today: string) {
  if (path === paths.analyticsExcluded) return path;
  const next = new URLSearchParams();
  const date = params.get("date");
  const month = params.get("month");
  let range = websiteRange(params.get("start"), params.get("end"), today);
  if (!range && isDateKey(date) && date <= today) range = { start: date, end: date };
  if (!range && isMonthKey(month) && isDateKey(`${month}-01`) && month <= today.slice(0, 7)) {
    const last = shiftDateKey(`${shiftMonthKey(month, 1)}-01`, -1);
    range = { start: `${month}-01`, end: last < today ? last : today };
  }
  if (range) {
    if (path === paths.analytics) next.set("date", range.end);
    else if (path === paths.analyticsEnquiries) next.set("month", range.end.slice(0, 7));
    else {
      next.set("start", range.start);
      next.set("end", range.end);
    }
  }
  if (params.get("bots") === "include") next.set("bots", "include");
  return next.size ? `${path}?${next}` : path;
}
