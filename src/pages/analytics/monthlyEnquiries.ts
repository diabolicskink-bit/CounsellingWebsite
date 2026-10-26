import {
  getPerthMonthKey,
  isEnquiryEventType,
  type AnalyticsVisit,
  type AnalyticsVisitEvent,
  type EnquiryEventType,
} from "../../contracts/analyticsContract.ts";

type MonthlyEnquiryRow = {
  visit: AnalyticsVisit;
  visitEvent: AnalyticsVisitEvent;
};

export function getMonthlyEnquiries(visits: AnalyticsVisit[], month: string, includeBots: boolean) {
  const rows: MonthlyEnquiryRow[] = [];
  const counts: Record<EnquiryEventType, number> = {
    enquiry_sent: 0,
    phone_link_clicked: 0,
    email_link_clicked: 0,
  };
  let excludedCount = 0;

  for (const visit of visits) {
    if (!includeBots && visit.isBot === true) continue;

    // Reports carry full journeys; select outcomes by event month, not visit start.
    for (const visitEvent of visit.events) {
      const { eventType, isEnquiryExcluded, occurredAt } = visitEvent;
      if (!isEnquiryEventType(eventType) && eventType !== "enquiry_failed") continue;
      if (getPerthMonthKey(new Date(occurredAt)) !== month) continue;

      rows.push({ visit, visitEvent });
      if (isEnquiryExcluded) excludedCount += 1;
      else if (isEnquiryEventType(eventType)) counts[eventType] += 1;
    }
  }

  rows.sort((left, right) => Date.parse(right.visitEvent.occurredAt) - Date.parse(left.visitEvent.occurredAt));

  // Keep excluded and failed rows available for review without counting them as enquiries.
  return {
    excludedCount,
    rows,
    summary: {
      enquiries: counts.enquiry_sent + counts.phone_link_clicked + counts.email_link_clicked,
      form: counts.enquiry_sent,
      phone: counts.phone_link_clicked,
      email: counts.email_link_clicked,
    },
  };
}
