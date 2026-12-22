import assert from "node:assert/strict";
import { test } from "node:test";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import { monthlyEnquiryMetricsSql, overviewDaysSql } from "../../../src/server/reporting/queries.ts";
import { readAnalytics } from "../../../src/server/reporting/reader.ts";
import { getAnalyticsSelection } from "../../../src/server/reporting/request.ts";
import { overviewTrendDays } from "../../../src/shared/reporting/reports.ts";
import { isAnalyticsReport } from "../../../src/shared/reporting/validation.ts";

const visitorId = "114ba8f9-96f8-41e1-a301-15112400759e";
const daily = { type: "daily", date: "2026-08-15" };
const range = { startDate: "2026-08-01", endDate: "2026-08-15", includeBots: false };
const page = {
  activeSeconds: "35",
  id: "e6bb1f87-203f-4ea8-812b-97d80b2d5e98",
  path: "/contact",
  viewedAt: "2026-08-15T03:00:00.000Z",
};
const event = {
  eventType: "contact_option_selected",
  id: "21ed6eca-8270-461e-bf7a-ea3a63e4d3ac",
  isEnquiryExcluded: false,
  occurredAt: "2026-08-15T03:04:00.000Z",
  pageViewId: page.id,
  properties: { option: "appointment" },
  source: "client",
};
const visit = {
  dateKey: daily.date,
  deviceType: "desktop",
  durationSeconds: "300",
  events: [event],
  gclid: "CjwK-test",
  id: "1a560836-220d-4d33-a05e-5f364891f9cb",
  isExcluded: false,
  landingPath: page.path,
  lastSeenAt: "2026-08-15T03:05:00.000Z",
  pageViews: [page],
  startedAt: new Date(page.viewedAt),
  trafficSource: "paid",
  totalVisits: "2",
  visitNumber: "2",
  visitorId,
};

function databaseRows(...rows) {
  return { query: async () => rows };
}

test("daily visits convert database timestamps, counts and serialized events", async () => {
  const row = { ...visit, events: JSON.stringify([{ ...event, properties: JSON.stringify(event.properties) }]) };
  const report = await readAnalytics(daily, databaseRows(row));

  assert.equal(report.date, daily.date);
  const [entry] = report.visits;
  assert.equal(entry.startedAt, page.viewedAt);
  assert.equal(entry.durationSeconds, 300);
  assert.equal(entry.pageViews[0].activeSeconds, 35);
  assert.deepEqual(entry.events, [event]);
});

test("invalid counts, attribution and exclusion flags cannot enter a journey", async () => {
  for (const patch of [
    { durationSeconds: null },
    { durationSeconds: "1e2" },
    { pageViews: [{ ...page, activeSeconds: 1.5 }] },
    { trafficSource: "repeat_paid", gclid: null },
    { totalVisits: 1 },
    { events: [{ ...event, isEnquiryExcluded: true }] },
    { events: [{ ...event, isEnquiryExcluded: undefined }] },
  ]) {
    await assert.rejects(readAnalytics(daily, databaseRows({ ...visit, ...patch })), TypeError, JSON.stringify(patch));
  }
});

test("visitor history includes excluded visits but rejects another browser's data", async () => {
  const selection = { type: "visitor", visitorId };
  const latest = { ...visit, isExcluded: true };
  const earlier = {
    ...latest, id: "7282c495-2cb7-44a7-a6db-3aaf692a724a", visitNumber: 1,
    events: "[]", pageViews: "[]",
  };
  const report = await readAnalytics(selection, databaseRows(latest, earlier));
  assert.equal(report.isExcluded, true);
  assert.deepEqual(report.visits.map(row => row.visitNumber), [2, 1]);
  assert.deepEqual(report.visits[1].events, []);

  const foreignVisit = { ...earlier, visitorId: "78c09df2-880c-44c8-8336-2a28fd0bb65c" };
  await assert.rejects(readAnalytics(selection, databaseRows(latest, foreignVisit)), TypeError);
});

test("monthly paid metrics apply the bot filter and reject impossible enquiry counts", async () => {
  const report = await readAnalytics({ type: "monthly", month: "2026-08", includeBots: true }, {
    async query(sql, parameters) {
      if (sql === monthlyEnquiryMetricsSql) {
        assert.deepEqual(parameters, ["2026-08", true]);
        return [{ paidAttributedEnquiries: "2", paidVisits: "3", paidVisitsWithEnquiry: "1", repeatPaidVisits: "4" }];
      }
      assert.deepEqual(parameters, ["2026-08"]);
      return [visit];
    },
  });

  assert.equal(report.visits.length, 1);
  assert.equal(report.paidVisits, 3);
  assert.equal(report.repeatPaidVisits, 4);
  assert.equal(report.paidAttributedEnquiries, 2);
  assert.equal(report.paidVisitsWithEnquiry, 1);
  assert.equal(isAnalyticsReport({ ...report, paidVisits: 0 }), false);
  assert.equal(isAnalyticsReport({ ...report, paidAttributedEnquiries: 0 }), false);
});

test("page views add up across routes even when the same visit reads both", async () => {
  const totals = { totalActiveSeconds: "370", totalPageViews: "8", totalVisits: "4" };
  const report = await readAnalytics({ type: "pageViews", ...range }, databaseRows(
    { ...totals, path: "/contact", activeSeconds: "250", pageViews: "5", visits: "3" },
    { ...totals, path: "/", activeSeconds: "120", pageViews: "3", visits: "2" },
  ));

  assert.equal(report.totalVisits, 4);
  assert.equal(report.totalPageViews, 8);
  assert.equal(report.totalActiveSeconds, 370);
  assert.deepEqual(report.routes.map(row => [row.path, row.visits]), [["/contact", 3], ["/", 2]]);
  assert.equal(isAnalyticsReport({ ...report, totalPageViews: 7 }), false);
});

test("referrer groups must be distinct and reconcile with the filtered totals", async () => {
  const totals = { totalVisits: "3", totalPageViews: "7", totalActiveSeconds: "120", totalEnquiryVisits: "1" };
  const report = await readAnalytics({ type: "referrers", ...range }, {
    async query(_sql, parameters) {
      assert.deepEqual(parameters, [range.startDate, range.endDate, false]);
      return [
        { ...totals, referrer: "google.com", visits: "2", pageViews: "5", activeSeconds: "90", enquiryVisits: "1" },
        { ...totals, referrer: "example.com", visits: "1", pageViews: "2", activeSeconds: "30", enquiryVisits: "0" },
      ];
    },
  });

  assert.equal(report.totalEnquiryVisits, 1);
  assert.equal(report.referrers[0].enquiryVisits, 1);
  const duplicates = report.referrers.map(row => ({ ...row, referrer: "google.com" }));
  assert.equal(isAnalyticsReport({ ...report, referrers: duplicates }), false);
  assert.equal(isAnalyticsReport({ ...report, totalEnquiryVisits: 2 }), false);
});

test("keyword coverage accounts for repeat clicks and cannot credit more untagged enquiries than visits", async () => {
  const report = await readAnalytics({ type: "keywords", ...range }, databaseRows({
    keyword: "counselling", latestVisitAt: new Date(page.viewedAt), matchTypes: ["e", "p"],
    visits: "3", repeatPaidVisits: "1", returningVisits: "1", enquiryVisits: "1",
    pageViews: "7", activeSeconds: "420", taggedVisits: "3", taggedEnquiryVisits: "1",
    totalPaidVisits: "3", totalRepeatPaidVisits: "1", totalEnquiryVisits: "2",
    totalPageViews: "9", totalActiveSeconds: "510",
  }));

  assert.equal(report.keywords[0].latestVisitAt, page.viewedAt);
  assert.equal(report.keywords[0].repeatPaidVisits, 1);
  assert.equal(report.taggedVisits, 3);
  assert.equal(report.taggedEnquiryVisits, 1);
  assert.equal(report.totalEnquiryVisits, 2);
  assert.equal(isAnalyticsReport({ ...report, taggedVisits: 4 }), false);
  assert.equal(isAnalyticsReport({ ...report, totalPaidVisits: 4, totalRepeatPaidVisits: 0 }), false);
  assert.equal(isAnalyticsReport({ ...report, totalEnquiryVisits: 3 }), false);
});

test("practice compares adjacent Perth periods and returns only reconciled totals", async () => {
  const { selection } = getAnalyticsSelection(
    { report: "practice", start: "2026-12-31", end: "2027-01-01" }, new Date("2027-01-01T16:00:00Z"),
  );
  const current = {
    visitors: 2, visits: 3, returning: 1, paid: 1, repeatPaid: 1, direct: 0, referral: 1, internal: 0,
    pageViews: 4, activeSeconds: 150, forms: 1, emailClicks: 0, phoneClicks: 1, failures: 1,
  };
  // An enquiry can occur after midnight on a visit that began before the period.
  const previous = {
    visitors: 0, visits: 0, returning: 0, paid: 0, repeatPaid: 0, direct: 0, referral: 0, internal: 0,
    pageViews: 0, activeSeconds: 0, forms: 1, emailClicks: 0, phoneClicks: 0, failures: 0,
  };
  const report = await readAnalytics(selection, {
    async query(_sql, [endDate, days]) {
      assert.equal(days, 2);
      if (endDate === "2027-01-01") return [{ ...current, visits: "3", visitorId }];
      assert.equal(endDate, "2026-12-30");
      return [previous];
    },
  });
  assert.deepEqual(report, { type: "practice", startDate: "2026-12-31", endDate: "2027-01-01", current, previous });
  assert.equal(isAnalyticsReport({ ...report, current: { ...current, repeatPaid: 2 } }), false);
});

test("overview keeps a continuous daily series and failed enquiries for follow-up", async () => {
  const selection = { type: "overview", endDate: "2026-08-16" };
  const days = Array.from({ length: overviewTrendDays }, (_, index) => ({
    date: new Date(Date.parse(selection.endDate) - (overviewTrendDays - 1 - index) * 86_400_000).toISOString().slice(0, 10),
    visits: String(index), paidVisits: 0, enquiries: 0,
  }));
  const enquiry = {
    eventId: event.id, eventType: "enquiry_failed", occurredAt: new Date(event.occurredAt),
    landingPath: page.path, trafficSource: "repeat_paid", visitId: visit.id, visitorId,
  };
  const database = {
    async query(sql, parameters) {
      assert.deepEqual(parameters, [selection.endDate, overviewTrendDays]);
      return sql === overviewDaysSql ? days : [enquiry];
    },
  };
  const report = await readAnalytics(selection, database);
  assert.equal(report.days.at(-1).date, selection.endDate);
  assert.equal(report.enquiries[0].occurredAt, event.occurredAt);
  assert.equal(report.enquiries[0].eventType, "enquiry_failed");

  // A gap would put every subsequent bar on the wrong day.
  days[3] = days[2];
  await assert.rejects(readAnalytics(selection, database), TypeError);
});

test("missing database configuration makes reporting unavailable", async context => {
  const original = process.env.DATABASE_URL;
  if (original !== undefined) context.after(() => { process.env.DATABASE_URL = original; });
  delete process.env.DATABASE_URL;

  await assert.rejects(readAnalytics(daily), AnalyticsDataUnavailableError);
});
