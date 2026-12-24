import { isAnalyticsReport } from "../../shared/reporting/validation.ts";
import {
  analyticsTrafficSources,
  isEnquiryEventType,
  overviewTrendDays,
  type AnalyticsReport,
  type AnalyticsTrafficSource,
  type AnalyticsVisit,
  type EnquiryEventType,
  type OverviewAnalyticsDay,
  type WebsiteActivityTotals,
} from "../../shared/reporting/reports.ts";
import { visitEventTypes } from "../../shared/visits/events.ts";
import type { VisitDatabase } from "../visit-database.ts";
import { resolveAnalyticsDatabase } from "./database.ts";
import type { AnalyticsSelection } from "./request.ts";
import { nonNegativeInteger, timestampString } from "./row-values.ts";
import {
  dailyAnalyticsSql,
  keywordAnalyticsSql,
  monthlyEnquiryAnalyticsSql,
  monthlyEnquiryMetricsSql,
  morningEnquiriesSql,
  overviewDaysSql,
  overviewEnquiriesSql,
  pageViewsAnalyticsSql,
  referrersAnalyticsSql,
  visitorAnalyticsSql,
  websiteActivitySql,
} from "./queries.ts";

type AnalyticsRow = Record<string, unknown>;

/** Count each browser ID once across the whole period. */
async function readWebsiteActivity(
  database: VisitDatabase, endDate: string, days: number,
): Promise<WebsiteActivityTotals> {
  const [row] = await database.query(websiteActivitySql, [endDate, days], {
    fetchOptions: { signal: AbortSignal.timeout(10_000) },
  });
  if (!row) throw new TypeError("Website activity totals are missing.");
  const count = (key: keyof WebsiteActivityTotals) => nonNegativeInteger(row[key], key);
  return {
    visitors: count("visitors"), visits: count("visits"), returning: count("returning"),
    paid: count("paid"), repeatPaid: count("repeatPaid"), direct: count("direct"),
    referral: count("referral"), internal: count("internal"),
    pageViews: count("pageViews"), activeSeconds: count("activeSeconds"),
    forms: count("forms"), emailClicks: count("emailClicks"), phoneClicks: count("phoneClicks"),
    failures: count("failures"),
  };
}

/** The reported day and the four weeks before it, so the email can compare the day with usual. */
export const morningTrendDays = 29;

export type MorningEnquiry = {
  eventType: EnquiryEventType | typeof visitEventTypes.enquiryFailed;
  landingPath: string;
  matchedKeyword: string | null;
  occurredAt: string;
  referrerHost: string | null;
  trafficSource: AnalyticsTrafficSource;
};

export type MorningSummary = {
  /** Oldest first, ending with the reported day. */
  days: OverviewAnalyticsDay[];
  /** The reported day's enquiry outcomes oldest first, failed sends included. */
  enquiries: MorningEnquiry[];
};

export type MorningAnalytics = MorningSummary & {
  /** Visits that started on the reported day, as Daily activity shows them by default: identified bots left out. */
  visits: AnalyticsVisit[];
};

function nullableText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

function morningEnquiry(row: AnalyticsRow): MorningEnquiry {
  const { eventType, landingPath, trafficSource } = row;
  if (
    !(isEnquiryEventType(String(eventType)) || eventType === visitEventTypes.enquiryFailed)
    || !analyticsTrafficSources.some(source => source === trafficSource)
    || typeof landingPath !== "string"
  ) {
    throw new TypeError("Analytics row has an invalid morning enquiry.");
  }
  return {
    eventType: eventType as MorningEnquiry["eventType"],
    landingPath,
    matchedKeyword: nullableText(row.matchedKeyword),
    occurredAt: timestampString(row.occurredAt, "morning enquiry time"),
    referrerHost: nullableText(row.referrerHost),
    trafficSource: trafficSource as AnalyticsTrafficSource,
  };
}

/** Daily counts for the comparison and the day's enquiry outcomes, which can start on an earlier visit. */
export async function readMorningSummary(date: string, database?: VisitDatabase): Promise<MorningSummary> {
  const selected = resolveAnalyticsDatabase(database);
  const query = (sql: string, parameters: unknown[]) =>
    selected.query(sql, parameters, { fetchOptions: { signal: AbortSignal.timeout(10_000) } }) as Promise<AnalyticsRow[]>;
  const [dayRows, enquiryRows] = await Promise.all([
    query(overviewDaysSql, [date, morningTrendDays]),
    query(morningEnquiriesSql, [date, 1]),
  ]);

  const days = dayRows.map(row => ({
    date: String(row.date),
    enquiries: nonNegativeInteger(row.enquiries, "morning enquiries"),
    paidVisits: nonNegativeInteger(row.paidVisits, "morning paid visits"),
    visits: nonNegativeInteger(row.visits, "morning visits"),
  }));
  if (days.length !== morningTrendDays || days.at(-1)?.date !== date) {
    throw new TypeError("Morning analytics days are incomplete.");
  }

  return { days, enquiries: enquiryRows.map(morningEnquiry) };
}

/** The visit breakdown reads the Daily report, so the email matches the page it links to. */
export async function readMorningAnalytics(date: string, database?: VisitDatabase): Promise<MorningAnalytics> {
  const selected = resolveAnalyticsDatabase(database);
  const [summary, daily] = await Promise.all([
    readMorningSummary(date, selected),
    readAnalytics({ type: "daily", date }, selected),
  ]);
  if (daily.type !== "daily") throw new TypeError("Morning analytics expected a daily report.");
  return { ...summary, visits: daily.visits.filter(visit => visit.isBot !== true) };
}

function jsonValue(value: unknown): unknown {
  return typeof value === "string" ? JSON.parse(value) : value;
}

function jsonArray(value: unknown, field: string): unknown[] {
  const values = jsonValue(value);
  if (!Array.isArray(values)) {
    throw new TypeError(`Analytics row has invalid ${field}.`);
  }
  return values;
}

function objectRow(value: unknown, field: string): AnalyticsRow {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`Analytics row has an invalid ${field}.`);
  }
  return value as AnalyticsRow;
}

function normalizeEvents(value: unknown) {
  return jsonArray(value, "events").map((event) => {
    const row = objectRow(event, "event");
    return {
      eventType: row.eventType,
      id: row.id,
      isEnquiryExcluded: row.isEnquiryExcluded,
      occurredAt: timestampString(row.occurredAt, "event time"),
      pageViewId: row.pageViewId ?? null,
      properties: jsonValue(row.properties),
      source: row.source,
    };
  });
}

function normalizePageViews(value: unknown) {
  return jsonArray(value, "page views").map((pageView) => {
    const row = objectRow(pageView, "page view");
    return {
      activeSeconds: nonNegativeInteger(row.activeSeconds, "page-view active time"),
      id: row.id,
      path: row.path,
      viewedAt: timestampString(row.viewedAt, "page-view time"),
    };
  });
}

function normalizeVisit(row: AnalyticsRow) {
  return {
    adCode: row.adCode ?? null,
    botCategory: row.botCategory ?? null,
    botName: row.botName ?? null,
    dateKey: row.dateKey,
    deviceType: row.deviceType,
    durationSeconds: nonNegativeInteger(row.durationSeconds, "duration"),
    events: normalizeEvents(row.events),
    gclid: row.gclid ?? null,
    id: row.id,
    isBot: row.isBot ?? null,
    isWebDriver: row.isWebDriver ?? null,
    landingPath: row.landingPath,
    lastSeenAt: timestampString(row.lastSeenAt, "last-seen time"),
    locationCountryCode: row.locationCountryCode ?? null,
    locationRegionCode: row.locationRegionCode ?? null,
    matchType: row.matchType ?? null,
    matchedKeyword: row.matchedKeyword ?? null,
    networkCode: row.networkCode ?? null,
    pageViews: normalizePageViews(row.pageViews),
    referrerHost: row.referrerHost ?? null,
    referrerUrl: row.referrerUrl ?? null,
    startedAt: timestampString(row.startedAt, "start time"),
    trafficSource: row.trafficSource,
    totalVisits: nonNegativeInteger(row.totalVisits, "total visits"),
    userAgent: row.userAgent ?? null,
    visitNumber: nonNegativeInteger(row.visitNumber, "visit number"),
    visitorId: row.visitorId,
  };
}

function validatedReport(report: unknown): AnalyticsReport {
  // Convert database representations above; keep domain rules in the shared contract.
  if (!isAnalyticsReport(report)) {
    throw new TypeError("Analytics query returned an invalid report.");
  }
  return report;
}

export async function readAnalytics(
  selection: AnalyticsSelection,
  database?: VisitDatabase,
): Promise<AnalyticsReport> {
  const selectedDatabase = resolveAnalyticsDatabase(database);

  if (selection.type === "practice") {
    const { start, end, previousEnd, days } = selection.period;
    const [current, previous] = await Promise.all([
      readWebsiteActivity(selectedDatabase, end, days),
      readWebsiteActivity(selectedDatabase, previousEnd, days),
    ]);
    return validatedReport({ type: "practice", startDate: start, endDate: end, current, previous });
  }

  if (selection.type === "referrers") {
    const rows = await selectedDatabase.query(referrersAnalyticsSql, [
      selection.startDate,
      selection.endDate,
      selection.includeBots,
    ]) as AnalyticsRow[];
    const totals = rows[0] ?? {
      totalActiveSeconds: 0,
      totalEnquiryVisits: 0,
      totalPageViews: 0,
      totalVisits: 0,
    };
    const referrers = rows
      .filter((row) => row.referrer !== null && row.referrer !== undefined)
      .map((row) => ({
        activeSeconds: nonNegativeInteger(row.activeSeconds, "referrer active time"),
        enquiryVisits: nonNegativeInteger(row.enquiryVisits, "referrer enquiry visits"),
        referrer: row.referrer,
        pageViews: nonNegativeInteger(row.pageViews, "referrer page views"),
        visits: nonNegativeInteger(row.visits, "referrer visits"),
      }));

    return validatedReport({
      endDate: selection.endDate,
      referrers,
      startDate: selection.startDate,
      totalActiveSeconds: nonNegativeInteger(totals.totalActiveSeconds, "total active time"),
      totalEnquiryVisits: nonNegativeInteger(totals.totalEnquiryVisits, "total enquiry visits"),
      totalPageViews: nonNegativeInteger(totals.totalPageViews, "total page views"),
      totalVisits: nonNegativeInteger(totals.totalVisits, "total visits"),
      type: "referrers",
    });
  }

  if (selection.type === "keywords") {
    const rows = await selectedDatabase.query(keywordAnalyticsSql, [
      selection.startDate,
      selection.endDate,
      selection.includeBots,
    ]) as AnalyticsRow[];
    const totals = rows[0] ?? {
      taggedEnquiryVisits: 0,
      taggedVisits: 0,
      totalActiveSeconds: 0,
      totalEnquiryVisits: 0,
      totalPageViews: 0,
      totalPaidVisits: 0,
      totalRepeatPaidVisits: 0,
    };
    const keywords = rows
      .filter((row) => row.keyword !== null && row.keyword !== undefined)
      .map((row) => ({
        activeSeconds: nonNegativeInteger(row.activeSeconds, "keyword active time"),
        enquiryVisits: nonNegativeInteger(row.enquiryVisits, "keyword enquiry visits"),
        keyword: row.keyword,
        latestVisitAt: timestampString(row.latestVisitAt, "keyword latest visit time"),
        matchTypes: jsonValue(row.matchTypes),
        pageViews: nonNegativeInteger(row.pageViews, "keyword page views"),
        repeatPaidVisits: nonNegativeInteger(row.repeatPaidVisits, "keyword repeat paid visits"),
        returningVisits: nonNegativeInteger(row.returningVisits, "keyword returning visits"),
        visits: nonNegativeInteger(row.visits, "keyword visits"),
      }));

    return validatedReport({
      endDate: selection.endDate,
      keywords,
      startDate: selection.startDate,
      taggedEnquiryVisits: nonNegativeInteger(totals.taggedEnquiryVisits, "tagged enquiry visits"),
      taggedVisits: nonNegativeInteger(totals.taggedVisits, "tagged visits"),
      totalActiveSeconds: nonNegativeInteger(totals.totalActiveSeconds, "paid visit active time"),
      totalEnquiryVisits: nonNegativeInteger(totals.totalEnquiryVisits, "paid enquiry visits"),
      totalPageViews: nonNegativeInteger(totals.totalPageViews, "paid page views"),
      totalPaidVisits: nonNegativeInteger(totals.totalPaidVisits, "paid visits"),
      totalRepeatPaidVisits: nonNegativeInteger(totals.totalRepeatPaidVisits, "repeat paid visits"),
      type: "keywords",
    });
  }

  if (selection.type === "overview") {
    const parameters = [selection.endDate, overviewTrendDays];
    const [dayRows, enquiryRows] = await Promise.all([
      selectedDatabase.query(overviewDaysSql, parameters),
      selectedDatabase.query(overviewEnquiriesSql, parameters),
    ]) as [AnalyticsRow[], AnalyticsRow[]];

    return validatedReport({
      type: "overview",
      endDate: selection.endDate,
      days: dayRows.map((row) => ({
        date: row.date,
        enquiries: nonNegativeInteger(row.enquiries, "overview enquiries"),
        paidVisits: nonNegativeInteger(row.paidVisits, "overview paid visits"),
        visits: nonNegativeInteger(row.visits, "overview visits"),
      })),
      enquiries: enquiryRows.map((row) => ({
        eventId: row.eventId,
        eventType: row.eventType,
        landingPath: row.landingPath,
        occurredAt: timestampString(row.occurredAt, "overview enquiry time"),
        referrerHost: row.referrerHost ?? null,
        trafficSource: row.trafficSource,
        visitId: row.visitId,
        visitorId: row.visitorId,
      })),
    });
  }

  if (selection.type === "pageViews") {
    const rows = await selectedDatabase.query(pageViewsAnalyticsSql, [
      selection.startDate,
      selection.endDate,
      selection.includeBots,
    ]) as AnalyticsRow[];
    const totals = rows[0] ?? {
      totalActiveSeconds: 0,
      totalPageViews: 0,
      totalVisits: 0,
    };
    const routes = rows
      .filter((row) => row.path !== null && row.path !== undefined)
      .map((row) => ({
        activeSeconds: nonNegativeInteger(row.activeSeconds, "route active time"),
        pageViews: nonNegativeInteger(row.pageViews, "route page views"),
        path: row.path,
        visits: nonNegativeInteger(row.visits, "route visits"),
      }));

    return validatedReport({
      endDate: selection.endDate,
      routes,
      startDate: selection.startDate,
      totalActiveSeconds: nonNegativeInteger(totals.totalActiveSeconds, "total active time"),
      totalPageViews: nonNegativeInteger(totals.totalPageViews, "total page views"),
      totalVisits: nonNegativeInteger(totals.totalVisits, "total visits"),
      type: "pageViews",
    });
  }

  switch (selection.type) {
    case "daily": {
      const rows = await selectedDatabase.query(dailyAnalyticsSql, [selection.date]) as AnalyticsRow[];
      return validatedReport({ type: "daily", date: selection.date, visits: rows.map(normalizeVisit) });
    }
    case "monthly": {
      const [rows, metricsRows] = await Promise.all([
        selectedDatabase.query(monthlyEnquiryAnalyticsSql, [selection.month]),
        selectedDatabase.query(monthlyEnquiryMetricsSql, [selection.month, selection.includeBots]),
      ]) as [AnalyticsRow[], AnalyticsRow[]];
      const metrics = metricsRows[0];
      if (!metrics) throw new TypeError("Monthly enquiry metrics are missing.");

      return validatedReport({
        type: "monthly",
        month: selection.month,
        paidAttributedEnquiries: nonNegativeInteger(metrics.paidAttributedEnquiries, "paid-attributed enquiries"),
        paidVisits: nonNegativeInteger(metrics.paidVisits, "paid visits"),
        paidVisitsWithEnquiry: nonNegativeInteger(metrics.paidVisitsWithEnquiry, "paid visits with enquiry"),
        repeatPaidVisits: nonNegativeInteger(metrics.repeatPaidVisits, "repeat paid visits"),
        visits: rows.map(normalizeVisit),
      });
    }
    case "visitor": {
      const rows = await selectedDatabase.query(
        visitorAnalyticsSql,
        [selection.visitorId],
      ) as AnalyticsRow[];
      return validatedReport({
        type: "visitor",
        visitorId: selection.visitorId,
        isExcluded: rows.length > 0 ? rows[0].isExcluded : false,
        visits: rows.map(normalizeVisit),
      });
    }
  }
}
