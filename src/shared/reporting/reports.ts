import type { AustralianVisitRegionCode, VisitDeviceType } from "../visits/clientEnvironment.ts";
import { visitEventTypes, type VisitEventProperties, type VisitEventSource } from "../visits/events.ts";

export const analyticsTrafficSources = [
  "direct",
  "internal",
  "paid",
  "repeat_paid",
  "referral",
] as const;

export type AnalyticsTrafficSource = (typeof analyticsTrafficSources)[number];

export function isPaidTrafficSource(source: AnalyticsTrafficSource) {
  return source === "paid" || source === "repeat_paid";
}

export const enquiryEventTypes = [
  visitEventTypes.enquirySent,
  visitEventTypes.phoneLinkClicked,
  visitEventTypes.emailLinkClicked,
] as const;

export type EnquiryEventType = (typeof enquiryEventTypes)[number];

export function isEnquiryEventType(eventType: string): eventType is EnquiryEventType {
  return enquiryEventTypes.some(type => type === eventType);
}

export type AnalyticsPageView = {
  activeSeconds: number;
  id: string;
  path: string;
  viewedAt: string;
};

export type AnalyticsVisitEvent = {
  eventType: string;
  id: string;
  isEnquiryExcluded: boolean;
  occurredAt: string;
  pageViewId: string | null;
  properties: VisitEventProperties;
  source: VisitEventSource;
};

export type AnalyticsVisit = {
  adCode: string | null;
  botCategory: string | null;
  botName: string | null;
  dateKey: string;
  deviceType: VisitDeviceType;
  durationSeconds: number;
  events: AnalyticsVisitEvent[];
  gclid: string | null;
  id: string;
  isBot: boolean | null;
  isWebDriver: boolean | null;
  landingPath: string;
  lastSeenAt: string;
  locationCountryCode: string | null;
  locationRegionCode: AustralianVisitRegionCode | null;
  matchType: string | null;
  matchedKeyword: string | null;
  networkCode: string | null;
  pageViews: AnalyticsPageView[];
  referrerHost: string | null;
  referrerUrl: string | null;
  startedAt: string;
  totalVisits: number;
  trafficSource: AnalyticsTrafficSource;
  userAgent: string | null;
  visitNumber: number;
  visitorId: string;
};

export type DailyAnalyticsReport = {
  date: string;
  type: "daily";
  visits: AnalyticsVisit[];
};

export type MonthlyAnalyticsReport = {
  month: string;
  paidAttributedEnquiries: number;
  paidVisits: number;
  paidVisitsWithEnquiry: number;
  repeatPaidVisits: number;
  type: "monthly";
  visits: AnalyticsVisit[];
};

export type PageViewRouteSummary = {
  activeSeconds: number;
  pageViews: number;
  path: string;
  visits: number;
};

export type PageViewsAnalyticsReport = {
  endDate: string;
  routes: PageViewRouteSummary[];
  startDate: string;
  totalActiveSeconds: number;
  totalPageViews: number;
  totalVisits: number;
  type: "pageViews";
};

export type ReferrerAnalyticsSummary = {
  activeSeconds: number;
  enquiryVisits: number;
  pageViews: number;
  referrer: string;
  visits: number;
};

export type ReferrersAnalyticsReport = {
  endDate: string;
  referrers: ReferrerAnalyticsSummary[];
  startDate: string;
  totalActiveSeconds: number;
  totalEnquiryVisits: number;
  totalPageViews: number;
  totalVisits: number;
  type: "referrers";
};

export type KeywordAnalyticsSummary = {
  activeSeconds: number;
  enquiryVisits: number;
  keyword: string;
  latestVisitAt: string;
  matchTypes: string[];
  pageViews: number;
  repeatPaidVisits: number;
  returningVisits: number;
  visits: number;
};

export type KeywordAnalyticsReport = {
  endDate: string;
  keywords: KeywordAnalyticsSummary[];
  startDate: string;
  taggedEnquiryVisits: number;
  taggedVisits: number;
  totalActiveSeconds: number;
  totalEnquiryVisits: number;
  totalPageViews: number;
  totalPaidVisits: number;
  totalRepeatPaidVisits: number;
  type: "keywords";
};

export type VisitorAnalyticsReport = {
  isExcluded: boolean;
  type: "visitor";
  visitorId: string;
  visits: AnalyticsVisit[];
};

export type ExcludedVisitorSummary = {
  excludedAt: string;
  firstSeenAt: string;
  latestSeenAt: string;
  totalVisits: number;
  visitorId: string;
};

export type ExcludedVisitorsReport = {
  type: "excluded";
  visitors: ExcludedVisitorSummary[];
};

export type ExcludedEnquirySummary = {
  eventId: string;
  eventType: EnquiryEventType;
  excludedAt: string;
  isVisitorExcluded: boolean;
  occurredAt: string;
  visitId: string;
  visitorId: string;
};

export type ExcludedEnquiriesReport = {
  enquiries: ExcludedEnquirySummary[];
  type: "excludedEnquiries";
};

/** Two consecutive 28-day periods ending today, so the latest can be compared with the one before. */
export const overviewTrendDays = 56;

export type OverviewAnalyticsDay = {
  date: string;
  enquiries: number;
  paidVisits: number;
  visits: number;
};

export type OverviewEnquiryEvent = {
  eventId: string;
  eventType: EnquiryEventType | typeof visitEventTypes.enquiryFailed;
  landingPath: string;
  occurredAt: string;
  referrerHost: string | null;
  trafficSource: AnalyticsTrafficSource;
  visitId: string;
  visitorId: string;
};

/** Daily totals oldest first, and enquiry outcomes in the same period newest first. */
export type OverviewAnalyticsReport = {
  days: OverviewAnalyticsDay[];
  endDate: string;
  enquiries: OverviewEnquiryEvent[];
  type: "overview";
};

/** Visits use their start date. Form results and contact clicks use the date each event occurred. */
export type WebsiteActivityTotals = {
  visitors: number;
  visits: number;
  returning: number;
  paid: number;
  repeatPaid: number;
  direct: number;
  referral: number;
  internal: number;
  pageViews: number;
  activeSeconds: number;
  forms: number;
  emailClicks: number;
  phoneClicks: number;
  failures: number;
};

/** The selected complete Perth days and the same number of days immediately before them. */
export type PracticeAnalyticsReport = {
  type: "practice";
  startDate: string;
  endDate: string;
  current: WebsiteActivityTotals;
  previous: WebsiteActivityTotals;
};

export type AnalyticsReport =
  | DailyAnalyticsReport
  | ExcludedEnquiriesReport
  | ExcludedVisitorsReport
  | KeywordAnalyticsReport
  | MonthlyAnalyticsReport
  | OverviewAnalyticsReport
  | PageViewsAnalyticsReport
  | PracticeAnalyticsReport
  | ReferrersAnalyticsReport
  | VisitorAnalyticsReport;

export type AnalyticsReportType = AnalyticsReport["type"];

export type AnalyticsReportOfType<Type extends AnalyticsReportType> = Extract<
  AnalyticsReport,
  { type: Type }
>;

export type AnalyticsApiResponse = {
  data: AnalyticsReport;
};

export type AnalyticsExclusionsApiResponse = {
  data: ExcludedVisitorsReport;
};

export type AnalyticsExclusionUpdateApiResponse = {
  data: {
    isExcluded: boolean;
    visitorId: string;
  };
};

export type AnalyticsEnquiryExclusionsApiResponse = {
  data: ExcludedEnquiriesReport;
};

export type AnalyticsEnquiryExclusionUpdateApiResponse = {
  data: {
    eventId: string;
    isExcluded: boolean;
  };
};
