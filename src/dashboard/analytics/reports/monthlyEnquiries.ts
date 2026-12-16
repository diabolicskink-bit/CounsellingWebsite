import { getPerthMonthKey } from "../../../shared/dates.ts";
import type { AnalyticsVisit } from "../../../shared/reporting/reports.ts";
import { getEnquiryOutcome, type EnquiryOutcome } from "../visits/enquiryOutcomes.ts";

export function getMonthlyEnquiries(visits: AnalyticsVisit[], month: string, includeBots: boolean) {
  const rows: EnquiryOutcome[] = [];
  const summary = { enquiries: 0, form: 0, phone: 0, email: 0 };
  let excludedCount = 0;

  for (const visit of visits) {
    if (!includeBots && visit.isBot === true) continue;

    // A journey can span months. Each outcome belongs to its Perth occurrence month.
    for (const visitEvent of visit.events) {
      const outcome = getEnquiryOutcome(visit, visitEvent);
      if (!outcome || getPerthMonthKey(new Date(visitEvent.occurredAt)) !== month) continue;

      rows.push(outcome);
      if (outcome.kind === "failed") continue;
      if (visitEvent.isEnquiryExcluded) {
        excludedCount += 1;
      } else {
        summary.enquiries += 1;
        summary[outcome.kind] += 1;
      }
    }
  }

  rows.sort((left, right) => Date.parse(right.visitEvent.occurredAt) - Date.parse(left.visitEvent.occurredAt));

  return { excludedCount, rows, summary };
}
