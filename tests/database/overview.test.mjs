// Opt-in PostgreSQL check: npm run test:database uses Preview from .env.preview.local.
// Every report source is shadowed by VALUES-backed CTEs; no retained data is read or changed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readAnalytics, readMorningSummary } from "../../src/server/reporting/reader.ts";
import { createFixtureDatabase, getPreviewSql } from "./preview.mjs";

const id = (prefix, number) => `${prefix}0000000-0000-4000-8000-00000000000${number}`;
const visit = number => id("a", number);
const visitor = number => id("b", number);
const event = number => id("c", number);
const uuid = value => `'${value}'::UUID`;

// Perth is UTC+8: 2026-08-15T16:00Z starts 16 August, the last day. The 56 days start on 22 June.
const overviewFixtureSql = `WITH
fixture_visits(visit_id, visitor_id, started_at, is_bot, traffic_source, gclid, landing_path, referrer_host) AS (
  VALUES
    (${uuid(visit(1))}, ${uuid(visitor(1))}, '2026-08-16T01:00:00Z'::TIMESTAMPTZ, FALSE, 'paid', 'g1', '/', 'www.google.com'),
    (${uuid(visit(2))}, ${uuid(visitor(1))}, '2026-08-16T02:00:00Z'::TIMESTAMPTZ, FALSE, 'paid', 'g1', '/contact', 'www.google.com'),
    (${uuid(visit(3))}, ${uuid(visitor(2))}, '2026-08-15T15:59:59Z'::TIMESTAMPTZ, FALSE, 'direct', NULL, '/fees', NULL),
    (${uuid(visit(4))}, ${uuid(visitor(3))}, '2026-08-15T16:00:00Z'::TIMESTAMPTZ, FALSE, 'referral', NULL, '/', 'example.org'),
    (${uuid(visit(5))}, ${uuid(visitor(4))}, '2026-08-16T03:00:00Z'::TIMESTAMPTZ, TRUE, 'direct', NULL, '/', NULL),
    (${uuid(visit(6))}, ${uuid(visitor(5))}, '2026-08-16T03:00:00Z'::TIMESTAMPTZ, FALSE, 'direct', NULL, '/', NULL),
    (${uuid(visit(7))}, ${uuid(visitor(6))}, '2026-06-21T15:59:59Z'::TIMESTAMPTZ, FALSE, 'direct', NULL, '/contact', NULL),
    (${uuid(visit(8))}, ${uuid(visitor(7))}, '2026-06-22T00:00:00Z'::TIMESTAMPTZ, NULL, 'direct', NULL, '/', NULL),
    (${uuid(visit(9))}, ${uuid(visitor(8))}, '2026-08-16T16:00:00Z'::TIMESTAMPTZ, FALSE, 'direct', NULL, '/', NULL)
),
visit_ledger AS (
  SELECT fixture_visits.*, NULL::TEXT AS ad_code, NULL::TEXT AS network_code,
    NULL::TEXT AS matched_keyword, NULL::TEXT AS match_type,
    ROW_NUMBER() OVER (PARTITION BY visitor_id ORDER BY started_at) AS visit_number
  FROM fixture_visits
),
site_page_views(visit_id, active_seconds) AS (
  VALUES (${uuid(visit(1))}, 30), (${uuid(visit(1))}, 70), (${uuid(visit(2))}, 40),
    (${uuid(visit(3))}, 100), (${uuid(visit(4))}, 10), (${uuid(visit(5))}, 90), (${uuid(visit(6))}, 50)
),
analytics_excluded_visitors(visitor_id) AS (VALUES (${uuid(visitor(5))})),
site_visit_events(id, visit_id, event_type, occurred_at) AS (
  VALUES
    (${uuid(event(1))}, ${uuid(visit(1))}, 'enquiry_sent', '2026-08-16T01:10:00Z'::TIMESTAMPTZ),
    (${uuid(event(2))}, ${uuid(visit(2))}, 'phone_link_clicked', '2026-08-16T02:10:00Z'::TIMESTAMPTZ),
    (${uuid(event(3))}, ${uuid(visit(4))}, 'enquiry_failed', '2026-08-15T17:00:00Z'::TIMESTAMPTZ),
    (${uuid(event(4))}, ${uuid(visit(4))}, 'email_link_clicked', '2026-08-15T17:05:00Z'::TIMESTAMPTZ),
    (${uuid(event(5))}, ${uuid(visit(5))}, 'enquiry_sent', '2026-08-16T03:10:00Z'::TIMESTAMPTZ),
    (${uuid(event(6))}, ${uuid(visit(6))}, 'enquiry_sent', '2026-08-16T03:10:00Z'::TIMESTAMPTZ),
    (${uuid(event(7))}, ${uuid(visit(7))}, 'enquiry_sent', '2026-06-21T16:30:00Z'::TIMESTAMPTZ),
    (${uuid(event(8))}, ${uuid(visit(1))}, 'instagram_link_clicked', '2026-08-16T01:20:00Z'::TIMESTAMPTZ),
    (${uuid(event(9))}, ${uuid(visit(9))}, 'enquiry_sent', '2026-08-16T16:10:00Z'::TIMESTAMPTZ)
),
analytics_excluded_enquiries(event_id) AS (VALUES (${uuid(event(4))})),`;

async function checkOverviewReport(database) {
  const report = await readAnalytics({ type: "overview", endDate: "2026-08-16" }, database);
  const counted = report.days.filter(day => day.visits || day.enquiries);
  assert.deepEqual([report.days[0].date, report.days.at(-1).date], ["2026-06-22", "2026-08-16"]);
  assert.deepEqual(counted, [
    // A visit that started the day before the period still contributes its enquiry on its own date.
    { date: "2026-06-22", visits: 1, paidVisits: 0, enquiries: 1 },
    { date: "2026-08-15", visits: 1, paidVisits: 0, enquiries: 0 },
    // A repeat paid visit counts as a visit, not another paid visit; bots and excluded visitors are left out.
    { date: "2026-08-16", visits: 3, paidVisits: 1, enquiries: 2 },
  ]);
  assert.deepEqual(report.enquiries.map(row => [row.eventId, row.eventType, row.trafficSource, row.landingPath]), [
    [event(2), "phone_link_clicked", "repeat_paid", "/contact"],
    [event(1), "enquiry_sent", "paid", "/"],
    // A failed send is listed without counting; the excluded email click from the same visit is not.
    [event(3), "enquiry_failed", "referral", "/"],
    [event(7), "enquiry_sent", "direct", "/contact"],
  ]);
  assert.equal(report.enquiries[0].referrerHost, "www.google.com");
}

test("overview SQL counts each Perth day and lists recent enquiry outcomes", async () => {
  await checkOverviewReport(createFixtureDatabase(await getPreviewSql(), overviewFixtureSql));
});

test("the morning summary covers four weeks before the day and lists its outcomes without IDs", async () => {
  const database = createFixtureDatabase(await getPreviewSql(), overviewFixtureSql);
  const morning = await readMorningSummary("2026-08-16", database);
  assert.deepEqual([morning.days.length, morning.days[0].date], [29, "2026-07-19"]);
  assert.deepEqual(morning.days.filter(day => day.visits || day.enquiries), [
    { date: "2026-08-15", visits: 1, paidVisits: 0, enquiries: 0 },
    { date: "2026-08-16", visits: 3, paidVisits: 1, enquiries: 2 },
  ]);
  // Oldest first, failed sends included; the excluded email click, bots and excluded visitors are not.
  assert.deepEqual(morning.enquiries.map(({ occurredAt, ...outcome }) => [Date.parse(occurredAt), outcome]), [
    [Date.parse("2026-08-15T17:00:00Z"), {
      eventType: "enquiry_failed", landingPath: "/", matchedKeyword: null, referrerHost: "example.org", trafficSource: "referral",
    }],
    [Date.parse("2026-08-16T01:10:00Z"), {
      eventType: "enquiry_sent", landingPath: "/", matchedKeyword: null, referrerHost: "www.google.com", trafficSource: "paid",
    }],
    [Date.parse("2026-08-16T02:10:00Z"), {
      eventType: "phone_link_clicked", landingPath: "/contact", matchedKeyword: null,
      referrerHost: "www.google.com", trafficSource: "repeat_paid",
    }],
  ]);
  // The visit began the day before this enquiry, which still belongs to the day it happened.
  const previous = await readMorningSummary("2026-06-22", database);
  assert.deepEqual(previous.days.at(-1), { date: "2026-06-22", visits: 1, paidVisits: 0, enquiries: 1 });
  assert.deepEqual(previous.enquiries.map(({ eventType, landingPath }) => [eventType, landingPath]), [["enquiry_sent", "/contact"]]);
});
