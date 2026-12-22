import { daysBetween } from "../../../shared/dates.ts";
import type { ContinuityReview } from "../../../shared/zanda/currentContinuity.ts";
import { daysAgo } from "../../format.ts";

/** Why an unbooked client appears for follow-up. */
export const followUpReasons: Record<ContinuityReview["reason"], string> = {
  initial: "No second booking", unbooked: "No next booking", cancelled: "Cancelled", missed: "No-show",
};

/** An interrupted appointment can be the only history available for a client. */
export function followUpDetail(row: ContinuityReview, today: string) {
  const reason = followUpReasons[row.reason];
  if (!row.lastCompleted) return `${reason} · ${daysAgo(row.daysSince)}`;
  const lastVisit = daysAgo(daysBetween(row.lastCompleted, today)).toLowerCase();
  return `${reason} · last seen ${lastVisit}`;
}
