import {
  getPerthDateKey,
  isAnalyticsDateKey,
  isAnalyticsMonthKey,
  isAnalyticsVisitorId,
} from "../../contracts/analyticsContract.ts";

export type AnalyticsSelection =
  | { date: string; type: "daily" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "keywords" }
  | { includeBots: boolean; month: string; type: "monthly" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "pageViews" }
  | { endDate: string; includeBots: boolean; startDate: string; type: "referrers" }
  | { type: "visitor"; visitorId: string };

export type AnalyticsRequest = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

export type AnalyticsResponse = {
  json(body: unknown): unknown;
  setHeader(name: string, value: string): void;
  status(statusCode: number): AnalyticsResponse;
};

export type AnalyticsSelectionResult =
  | { selection: AnalyticsSelection; type: "valid" }
  | { type: "invalid" };

const allowedQueryKeys = new Set(["bots", "date", "end", "month", "report", "start", "visitor"]);
const maximumReportRangeDays = 366;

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

  if (report && report !== "keywords" && report !== "referrers") {
    return { type: "invalid" };
  }

  if (startDate || endDate) {
    if (date || month || visitorId || !isAnalyticsDateKey(startDate) || !isAnalyticsDateKey(endDate)) {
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
    return isAnalyticsMonthKey(month)
      ? { type: "valid", selection: { type: "monthly", month, includeBots: bots === "include" } }
      : { type: "invalid" };
  }

  const selectedDate = date || getPerthDateKey(now);

  return isAnalyticsDateKey(selectedDate)
    ? { type: "valid", selection: { type: "daily", date: selectedDate } }
    : { type: "invalid" };
}

export function parseExclusionUpdate(body: Record<string, unknown>) {
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes("visitorId") || !keys.includes("excluded")) {
    return null;
  }

  const { visitorId, excluded } = body;
  if (!isAnalyticsVisitorId(visitorId) || typeof excluded !== "boolean") return null;

  return { visitorId, excluded };
}
