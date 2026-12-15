import {
  isEnquiryEventType,
  type AnalyticsVisit,
  type AnalyticsVisitEvent,
  type EnquiryEventType,
} from "../../contracts/analyticsContract.ts";
import { visitEventTypes } from "../../contracts/visitEventContract.ts";

export const enquiryChannels = {
  enquiry_sent: "form",
  email_link_clicked: "email",
  phone_link_clicked: "phone",
} as const satisfies Record<EnquiryEventType, string>;

export type EnquiryOutcome = {
  kind: (typeof enquiryChannels)[EnquiryEventType] | "failed";
  visit: AnalyticsVisit;
  visitEvent: AnalyticsVisitEvent;
};

// Monthly reports and visitor journeys also show failed sends alongside actual enquiries.
export function getEnquiryOutcome(visit: AnalyticsVisit, visitEvent: AnalyticsVisitEvent): EnquiryOutcome | null {
  const { eventType } = visitEvent;
  if (isEnquiryEventType(eventType)) return { kind: enquiryChannels[eventType], visit, visitEvent };
  if (eventType === visitEventTypes.enquiryFailed) return { kind: "failed", visit, visitEvent };
  return null;
}
