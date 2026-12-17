import type { AnalyticsRequest } from "../http/analytics.ts";
import { getPerthDateKey, isDateKey, isMonthKey } from "../../shared/dates.ts";
import { practicePeriod, type PracticePeriod } from "../../shared/practicePeriod.ts";
import { isAnalyticsId, isAnalyticsVisitorId } from "../../shared/reporting/validation.ts";
import { getJsonPayloadBody, getJsonRequestBodyBlock, type BodyRequest } from "../http/request-body.ts";

export type AnalyticsSelection =
  | { date: string; type: "daily" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "keywords" }
  | { includeBots: boolean; month: string; type: "monthly" }
  | { endDate: string; type: "overview" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "pageViews" }
  | { period: PracticePeriod; type: "practice" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "referrers" }
  | { type: "visitor"; visitorId: string };

export type AnalyticsExclusionRequest = AnalyticsRequest & BodyRequest;

export type AnalyticsSelectionResult =
  | { selection: AnalyticsSelection; type: "valid" }
  | { type: "invalid" };

const allowedQueryKeys = new Set(["bots", "date", "end", "month", "report", "start", "visitor"]);
const maximumReportRangeDays = 366;
const maxExclusionBodyBytes = 1024;

function getSingleQueryValue(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function daysBetween(startDate: string, endDate: string) {
  const start = Date.parse(`${startDate}T12:00:00.000Z`);
  const end = Date.parse(`${endDate}T12:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

export function getAnalyticsSelection(
  query: AnalyticsRequest["query"],
  now: Date,
): AnalyticsSelectionResult {
  const normalizedQuery = query ?? {};

  if (Object.entries(normalizedQuery).some(([key, value]) =>
    !allowedQueryKeys.has(key) || Array.isArray(value)
  )) {
    return { type: "invalid" };
  }

  const date = getSingleQueryValue(normalizedQuery.date);
  const endDate = getSingleQueryValue(normalizedQuery.end);
  const month = getSingleQueryValue(normalizedQuery.month);
  const report = getSingleQueryValue(normalizedQuery.report);
  const startDate = getSingleQueryValue(normalizedQuery.start);
  const visitorId = getSingleQueryValue(normalizedQuery.visitor).toLowerCase();
  const bots = getSingleQueryValue(normalizedQuery.bots);

  if (bots && bots !== "include") {
    return { type: "invalid" };
  }

  // The overview always ends today and omits identified bots, so it takes no other parameter.
  if (report === "overview") {
    return Object.keys(normalizedQuery).length === 1
      ? { type: "valid", selection: { type: "overview", endDate: getPerthDateKey(now) } }
      : { type: "invalid" };
  }

  if (report === "practice") {
    const period = practicePeriod(startDate, endDate, getPerthDateKey(now));
    return period && Object.keys(normalizedQuery).length === 3
      ? { type: "valid", selection: { type: "practice", period } }
      : { type: "invalid" };
  }

  if (report && report !== "keywords" && report !== "referrers") {
    return { type: "invalid" };
  }

  if (startDate || endDate) {
    if (date || month || visitorId || !isDateKey(startDate) || !isDateKey(endDate)) {
      return { type: "invalid" };
    }

    const rangeDays = daysBetween(startDate, endDate) + 1;
    if (rangeDays > maximumReportRangeDays || rangeDays < 1 || endDate > getPerthDateKey(now)) {
      return { type: "invalid" };
    }

    return {
      type: "valid",
      selection: {
        endDate,
        includeBots: bots === "include",
        startDate,
        type: report === "keywords" || report === "referrers" ? report : "pageViews",
      },
    };
  }

  if ([date, month, visitorId].filter(Boolean).length > 1) {
    return { type: "invalid" };
  }

  if (report || (bots && !month)) {
    return { type: "invalid" };
  }

  if (visitorId) {
    return isAnalyticsVisitorId(visitorId)
      ? { type: "valid", selection: { type: "visitor", visitorId } }
      : { type: "invalid" };
  }

  if (month) {
    return isMonthKey(month)
      ? { type: "valid", selection: { type: "monthly", month, includeBots: bots === "include" } }
      : { type: "invalid" };
  }

  const selectedDate = date || getPerthDateKey(now);

  return isDateKey(selectedDate)
    ? { type: "valid", selection: { type: "daily", date: selectedDate } }
    : { type: "invalid" };
}

export function parseExclusionUpdate(
  request: AnalyticsExclusionRequest,
  idField: "eventId" | "visitorId",
): { id: string; excluded: boolean } | { status: number } {
  const block = getJsonRequestBodyBlock(request, maxExclusionBodyBytes);
  if (block) return block;

  const body = getJsonPayloadBody(request);
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes(idField) || !keys.includes("excluded")) {
    return { status: 400 };
  }

  const id = body[idField];
  const { excluded } = body;
  if (!isAnalyticsId(id) || typeof excluded !== "boolean") return { status: 400 };

  return { id, excluded };
}
