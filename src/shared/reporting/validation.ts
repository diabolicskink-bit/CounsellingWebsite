import { australianVisitRegionCodes, visitDeviceTypes } from "../visits/clientEnvironment.ts";
import { visitEventSources, visitEventTypes } from "../visits/events.ts";
import { isDateKey, isMonthKey } from "../dates.ts";
import {
  analyticsTrafficSources,
  enquiryEventTypes,
  isEnquiryEventType,
  type AnalyticsPageView,
  type AnalyticsVisitEvent,
  type AnalyticsVisit,
  type PageViewRouteSummary,
  type ReferrerAnalyticsSummary,
  type KeywordAnalyticsSummary,
  type ExcludedVisitorSummary,
  type ExcludedEnquirySummary,
  overviewTrendDays,
  type OverviewAnalyticsDay,
  type OverviewEnquiryEvent,
  type AnalyticsReport,
  type AnalyticsReportType,
  type AnalyticsReportOfType,
} from "./reports.ts";

type UnknownRecord = Record<string, unknown>;

const analyticsIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const analyticsTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const countryCodePattern = /^[A-Z]{2}$/;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isOneOf<Value extends string>(values: readonly Value[], value: unknown): value is Value {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function isArrayOf<Item>(value: unknown, isItem: (item: unknown) => item is Item): value is Item[] {
  return Array.isArray(value) && value.every((item) => isItem(item));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isNonEmptyString(value);
}

function isNullableBoolean(value: unknown): value is boolean | null {
  return value === null || typeof value === "boolean";
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value)
    && Object.values(value).every((propertyValue) => typeof propertyValue === "string");
}

function sumOf<Row>(rows: readonly Row[], getValue: (row: Row) => number) {
  return rows.reduce((total, row) => total + getValue(row), 0);
}

export function isAnalyticsTimestamp(value: unknown): value is string {
  return isNonEmptyString(value)
    && analyticsTimestampPattern.test(value)
    && !Number.isNaN(Date.parse(value));
}

export function isAnalyticsId(value: unknown): value is string {
  return typeof value === "string" && analyticsIdPattern.test(value);
}

export function isAnalyticsVisitorId(value: unknown): value is string {
  return isAnalyticsId(value);
}

function hasDateRange(report: UnknownRecord) {
  return isDateKey(report.startDate)
    && isDateKey(report.endDate)
    && report.startDate <= report.endDate;
}

function isVisitLocation(countryCode: unknown, regionCode: unknown) {
  if (countryCode === null) {
    return regionCode === null;
  }

  if (typeof countryCode !== "string" || !countryCodePattern.test(countryCode)) {
    return false;
  }

  return countryCode === "AU"
    ? isOneOf(australianVisitRegionCodes, regionCode)
    : regionCode === null;
}

function isAnalyticsPageView(value: unknown): value is AnalyticsPageView {
  return isRecord(value)
    && isNonNegativeInteger(value.activeSeconds)
    && isAnalyticsId(value.id)
    && isNonEmptyString(value.path)
    && isAnalyticsTimestamp(value.viewedAt);
}

function isAnalyticsVisitEvent(value: unknown): value is AnalyticsVisitEvent {
  return isRecord(value)
    && isNonEmptyString(value.eventType)
    && isAnalyticsId(value.id)
    && typeof value.isEnquiryExcluded === "boolean"
    && (!value.isEnquiryExcluded || isEnquiryEventType(value.eventType))
    && isAnalyticsTimestamp(value.occurredAt)
    && (value.pageViewId === null || isAnalyticsId(value.pageViewId))
    && isStringRecord(value.properties)
    && isOneOf(visitEventSources, value.source);
}

function isAnalyticsVisit(value: unknown): value is AnalyticsVisit {
  return isRecord(value)
    && isNullableString(value.adCode)
    && isNullableString(value.botCategory)
    && isNullableString(value.botName)
    && isDateKey(value.dateKey)
    && isOneOf(visitDeviceTypes, value.deviceType)
    && isNonNegativeInteger(value.durationSeconds)
    && isArrayOf(value.events, isAnalyticsVisitEvent)
    && isNullableString(value.gclid)
    && isAnalyticsId(value.id)
    && isNullableBoolean(value.isBot)
    && isNullableBoolean(value.isWebDriver)
    && isNonEmptyString(value.landingPath)
    && isAnalyticsTimestamp(value.lastSeenAt)
    && isVisitLocation(value.locationCountryCode, value.locationRegionCode)
    && isNullableString(value.matchType)
    && isNullableString(value.matchedKeyword)
    && isNullableString(value.networkCode)
    && isArrayOf(value.pageViews, isAnalyticsPageView)
    && isNullableString(value.referrerHost)
    && isNullableString(value.referrerUrl)
    && isAnalyticsTimestamp(value.startedAt)
    && isPositiveInteger(value.totalVisits)
    && isOneOf(analyticsTrafficSources, value.trafficSource)
    && (value.trafficSource !== "repeat_paid" || value.gclid !== null)
    && isNullableString(value.userAgent)
    && isPositiveInteger(value.visitNumber)
    && value.visitNumber <= value.totalVisits
    && isAnalyticsVisitorId(value.visitorId);
}

function isPageViewRouteSummary(value: unknown): value is PageViewRouteSummary {
  return isRecord(value)
    && isNonNegativeInteger(value.activeSeconds)
    && isPositiveInteger(value.pageViews)
    && isNonEmptyString(value.path)
    && isPositiveInteger(value.visits);
}

function isReferrerAnalyticsSummary(value: unknown): value is ReferrerAnalyticsSummary {
  return isRecord(value)
    && isNonNegativeInteger(value.activeSeconds)
    && isNonNegativeInteger(value.enquiryVisits)
    && isNonNegativeInteger(value.pageViews)
    && isNonEmptyString(value.referrer)
    && isPositiveInteger(value.visits)
    && value.enquiryVisits <= value.visits;
}

function isKeywordAnalyticsSummary(value: unknown): value is KeywordAnalyticsSummary {
  return isRecord(value)
    && isNonNegativeInteger(value.activeSeconds)
    && isNonNegativeInteger(value.enquiryVisits)
    && isNonEmptyString(value.keyword)
    && isAnalyticsTimestamp(value.latestVisitAt)
    && isArrayOf(value.matchTypes, isNonEmptyString)
    && isNonNegativeInteger(value.pageViews)
    && isNonNegativeInteger(value.repeatPaidVisits)
    && isNonNegativeInteger(value.returningVisits)
    && isPositiveInteger(value.visits)
    && value.enquiryVisits <= value.visits
    && value.repeatPaidVisits <= value.visits
    && value.returningVisits <= value.visits;
}

export function isExcludedVisitorSummary(value: unknown): value is ExcludedVisitorSummary {
  return isRecord(value)
    && isAnalyticsTimestamp(value.excludedAt)
    && isAnalyticsTimestamp(value.firstSeenAt)
    && isAnalyticsTimestamp(value.latestSeenAt)
    && isPositiveInteger(value.totalVisits)
    && isAnalyticsVisitorId(value.visitorId);
}

export function isExcludedEnquirySummary(value: unknown): value is ExcludedEnquirySummary {
  return isRecord(value)
    && isAnalyticsId(value.eventId)
    && isOneOf(enquiryEventTypes, value.eventType)
    && isAnalyticsTimestamp(value.excludedAt)
    && typeof value.isVisitorExcluded === "boolean"
    && isAnalyticsTimestamp(value.occurredAt)
    && isAnalyticsId(value.visitId)
    && isAnalyticsVisitorId(value.visitorId);
}

function isDailyReport(report: UnknownRecord) {
  return isDateKey(report.date)
    && isArrayOf(report.visits, isAnalyticsVisit);
}

function isMonthlyReport(report: UnknownRecord) {
  return isMonthKey(report.month)
    && isNonNegativeInteger(report.paidAttributedEnquiries)
    && isNonNegativeInteger(report.paidVisits)
    && isNonNegativeInteger(report.paidVisitsWithEnquiry)
    && isNonNegativeInteger(report.repeatPaidVisits)
    && report.paidVisitsWithEnquiry <= report.paidVisits
    && report.paidVisitsWithEnquiry <= report.paidAttributedEnquiries
    && isArrayOf(report.visits, isAnalyticsVisit);
}

function isVisitorReport(report: UnknownRecord) {
  const { visitorId, visits } = report;

  return typeof report.isExcluded === "boolean"
    && isAnalyticsVisitorId(visitorId)
    && isArrayOf(visits, isAnalyticsVisit)
    && visits.every((visit) => visit.visitorId === visitorId);
}

function isExcludedVisitorsReport(report: UnknownRecord) {
  return isArrayOf(report.visitors, isExcludedVisitorSummary);
}

function isExcludedEnquiriesReport(report: UnknownRecord) {
  return isArrayOf(report.enquiries, isExcludedEnquirySummary);
}

function isPageViewsReport(report: UnknownRecord) {
  const { routes, totalVisits } = report;

  return hasDateRange(report)
    && isArrayOf(routes, isPageViewRouteSummary)
    && isNonNegativeInteger(report.totalActiveSeconds)
    && isNonNegativeInteger(report.totalPageViews)
    && isNonNegativeInteger(totalVisits)
    && sumOf(routes, (route) => route.activeSeconds) === report.totalActiveSeconds
    && sumOf(routes, (route) => route.pageViews) === report.totalPageViews
    && routes.every((route) => route.visits <= totalVisits);
}

function isReferrersReport(report: UnknownRecord) {
  const { referrers } = report;

  return hasDateRange(report)
    && isArrayOf(referrers, isReferrerAnalyticsSummary)
    && isNonNegativeInteger(report.totalActiveSeconds)
    && isNonNegativeInteger(report.totalEnquiryVisits)
    && isNonNegativeInteger(report.totalPageViews)
    && isNonNegativeInteger(report.totalVisits)
    && new Set(referrers.map((row) => row.referrer)).size === referrers.length
    && sumOf(referrers, (row) => row.activeSeconds) === report.totalActiveSeconds
    && sumOf(referrers, (row) => row.enquiryVisits) === report.totalEnquiryVisits
    && sumOf(referrers, (row) => row.pageViews) === report.totalPageViews
    && sumOf(referrers, (row) => row.visits) === report.totalVisits;
}

function isKeywordsReport(report: UnknownRecord) {
  const { keywords } = report;

  if (
    !hasDateRange(report)
    || !isArrayOf(keywords, isKeywordAnalyticsSummary)
    || !isNonNegativeInteger(report.taggedEnquiryVisits)
    || !isNonNegativeInteger(report.taggedVisits)
    || !isNonNegativeInteger(report.totalActiveSeconds)
    || !isNonNegativeInteger(report.totalEnquiryVisits)
    || !isNonNegativeInteger(report.totalPageViews)
    || !isNonNegativeInteger(report.totalPaidVisits)
    || !isNonNegativeInteger(report.totalRepeatPaidVisits)
  ) {
    return false;
  }

  const taggedVisits = sumOf(keywords, (keyword) => keyword.visits);
  const taggedEnquiryVisits = sumOf(keywords, (keyword) => keyword.enquiryVisits);
  const taggedRepeatPaidVisits = sumOf(keywords, (keyword) => keyword.repeatPaidVisits);
  const untaggedVisits = report.totalPaidVisits + report.totalRepeatPaidVisits - taggedVisits;
  const untaggedEnquiryVisits = report.totalEnquiryVisits - taggedEnquiryVisits;

  return taggedVisits === report.taggedVisits
    && taggedEnquiryVisits === report.taggedEnquiryVisits
    && taggedVisits - taggedRepeatPaidVisits <= report.totalPaidVisits
    && taggedRepeatPaidVisits <= report.totalRepeatPaidVisits
    && untaggedEnquiryVisits >= 0
    && untaggedEnquiryVisits <= untaggedVisits
    && sumOf(keywords, (keyword) => keyword.activeSeconds) <= report.totalActiveSeconds
    && sumOf(keywords, (keyword) => keyword.pageViews) <= report.totalPageViews;
}

function isOverviewDay(value: unknown): value is OverviewAnalyticsDay {
  return isRecord(value)
    && isDateKey(value.date)
    && isNonNegativeInteger(value.enquiries)
    && isNonNegativeInteger(value.paidVisits)
    && isNonNegativeInteger(value.visits)
    && value.paidVisits <= value.visits;
}

function isOverviewEnquiryEvent(value: unknown): value is OverviewEnquiryEvent {
  return isRecord(value)
    && isAnalyticsId(value.eventId)
    && (isOneOf(enquiryEventTypes, value.eventType) || value.eventType === visitEventTypes.enquiryFailed)
    && isNonEmptyString(value.landingPath)
    && isAnalyticsTimestamp(value.occurredAt)
    && isNullableString(value.referrerHost)
    && isOneOf(analyticsTrafficSources, value.trafficSource)
    && isAnalyticsId(value.visitId)
    && isAnalyticsVisitorId(value.visitorId);
}

function isOverviewReport(report: UnknownRecord) {
  const { days, endDate } = report;
  if (!isDateKey(endDate) || !isArrayOf(days, isOverviewDay) || days.length !== overviewTrendDays) return false;

  const endTime = Date.parse(`${endDate}T12:00:00Z`);
  return days.every((day, index) =>
    Date.parse(`${day.date}T12:00:00Z`) === endTime - (overviewTrendDays - 1 - index) * 86_400_000)
    && isArrayOf(report.enquiries, isOverviewEnquiryEvent);
}

function isWebsiteActivityTotals(value: unknown) {
  return isRecord(value)
    && isNonNegativeInteger(value.visitors)
    && isNonNegativeInteger(value.visits)
    && isNonNegativeInteger(value.returning)
    && value.visitors <= value.visits
    && value.returning <= value.visits
    && isNonNegativeInteger(value.paid)
    && isNonNegativeInteger(value.repeatPaid)
    && isNonNegativeInteger(value.direct)
    && isNonNegativeInteger(value.referral)
    && isNonNegativeInteger(value.internal)
    && value.paid + value.repeatPaid + value.direct + value.referral + value.internal === value.visits
    && isNonNegativeInteger(value.pageViews)
    && isNonNegativeInteger(value.activeSeconds)
    && isNonNegativeInteger(value.forms)
    && isNonNegativeInteger(value.emailClicks)
    && isNonNegativeInteger(value.phoneClicks)
    && isNonNegativeInteger(value.failures);
}

function isPracticeReport(report: UnknownRecord) {
  return hasDateRange(report)
    && isWebsiteActivityTotals(report.current)
    && isWebsiteActivityTotals(report.previous);
}

// Keyed by report type so that adding a report to the union without a validator fails to compile.
const reportValidators: Readonly<Record<AnalyticsReportType, (report: UnknownRecord) => boolean>> = {
  daily: isDailyReport,
  excluded: isExcludedVisitorsReport,
  excludedEnquiries: isExcludedEnquiriesReport,
  keywords: isKeywordsReport,
  monthly: isMonthlyReport,
  overview: isOverviewReport,
  pageViews: isPageViewsReport,
  practice: isPracticeReport,
  referrers: isReferrersReport,
  visitor: isVisitorReport,
};

const analyticsReportTypes = Object.keys(reportValidators) as AnalyticsReportType[];

export function isAnalyticsReport(value: unknown): value is AnalyticsReport {
  return isRecord(value)
    && isOneOf(analyticsReportTypes, value.type)
    && reportValidators[value.type](value);
}

export function isAnalyticsReportOfType<Type extends AnalyticsReportType>(
  value: unknown,
  expectedType: Type,
): value is AnalyticsReportOfType<Type> {
  return isAnalyticsReport(value) && value.type === expectedType;
}

export function isAnalyticsApiResponseOfType<Type extends AnalyticsReportType>(
  value: unknown,
  expectedType: Type,
): value is { data: AnalyticsReportOfType<Type> } {
  return isRecord(value) && isAnalyticsReportOfType(value.data, expectedType);
}

export function matchesExclusionUpdate(
  value: unknown,
  field: "eventId" | "visitorId",
  id: string,
  excluded: boolean,
) {
  return isRecord(value)
    && isRecord(value.data)
    && value.data[field] === id
    && value.data.isExcluded === excluded;
}
