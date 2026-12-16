import {
  isEnquiryEventType,
  overviewTrendDays,
  type OverviewAnalyticsDay,
  type OverviewEnquiryEvent,
} from "../../contracts/analyticsContract.ts";

export const trendPeriodDays = overviewTrendDays / 2;
/** How long a failed send stays on the to-do list without a later enquiry from the same browser. */
export const failedSendFollowUpDays = 14;

type Totals = Pick<OverviewAnalyticsDay, "enquiries" | "paidVisits" | "visits">;

function totals(days: OverviewAnalyticsDay[]): Totals {
  return days.reduce((sum, day) => ({
    enquiries: sum.enquiries + day.enquiries,
    paidVisits: sum.paidVisits + day.paidVisits,
    visits: sum.visits + day.visits,
  }), { enquiries: 0, paidVisits: 0, visits: 0 });
}

/** The latest period, which ends with today so far, and the same number of days before it. */
export function trendPeriods(days: OverviewAnalyticsDay[]) {
  const recent = days.slice(-trendPeriodDays);
  return { recent, current: totals(recent), previous: totals(days.slice(0, -trendPeriodDays)) };
}

/**
 * Failed form sends with no counted enquiry afterwards from the same browser. The person may have
 * phoned or used another device, so these are prompts to check, not lost enquiries.
 */
export function unansweredFailures(enquiries: OverviewEnquiryEvent[], now: number) {
  const cutoff = now - failedSendFollowUpDays * 86_400_000;
  return enquiries.filter(failed => failed.eventType === "enquiry_failed"
    && Date.parse(failed.occurredAt) >= cutoff
    && !enquiries.some(later => later.visitorId === failed.visitorId
      && isEnquiryEventType(later.eventType)
      && Date.parse(later.occurredAt) >= Date.parse(failed.occurredAt)));
}
