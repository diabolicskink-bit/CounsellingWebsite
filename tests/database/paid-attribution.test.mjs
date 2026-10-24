// Real reporting SQL over synthetic Preview CTEs; retained data is never read or changed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";
import { readAnalytics } from "../../src/server/reporting/reader.ts";

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const fixtureSql = `WITH
fixture_visits(number, visitor, started_at, is_bot, gclid, ad_code, network_code, matched_keyword, match_type) AS (
  VALUES
    (1, 1, '2026-08-31T15:59:00Z'::TIMESTAMPTZ, FALSE, 'click-a', 'a', 'g', 'counselling', 'e'),
    (2, 1, '2026-09-01T02:00:00Z', FALSE, 'click-a', 'a', 'g', 'counselling', 'e'),
    (3, 2, '2026-09-01T03:00:00Z', FALSE, 'click-a', 'a', 'g', 'counselling', 'e'),
    (4, 4, '2026-09-01T04:00:00Z', FALSE, 'click-a', 'b', 'g', 'counselling', 'e'),
    (5, 5, '2026-09-01T04:00:00Z', FALSE, 'click-a', 'a', 'd', 'counselling', 'e'),
    (6, 6, '2026-09-01T04:00:00Z', FALSE, 'click-a', 'a', 'g', 'relationships', 'e'),
    (7, 7, '2026-09-01T04:00:00Z', FALSE, 'click-a', 'a', 'g', 'counselling', 'p'),
    (8, 8, '2026-09-01T04:00:00Z', FALSE, NULL, 'a', 'g', 'counselling', 'e'),
    (9, 9, '2026-09-01T04:00:00Z', FALSE, NULL, 'a', 'g', 'counselling', 'e'),
    (10, 10, '2026-09-01T04:00:00Z', FALSE, 'click-null', NULL, NULL, NULL, NULL),
    (11, 11, '2026-09-01T04:00:00Z', FALSE, 'click-null', NULL, NULL, NULL, NULL),
    (12, 12, '2026-08-31T14:00:00Z', TRUE, 'click-bot', 'a', 'g', 'counselling', 'e'),
    (13, 13, '2026-09-01T04:00:00Z', FALSE, 'click-bot', 'a', 'g', 'counselling', 'e'),
    (14, 14, '2026-08-31T14:00:00Z', FALSE, 'click-excluded', 'a', 'g', 'counselling', 'e'),
    (15, 15, '2026-09-01T04:00:00Z', FALSE, 'click-excluded', 'a', 'g', 'counselling', 'e')
),
visit_ledger AS (
  SELECT
    ('00000000-0000-4000-8000-' || LPAD(number::TEXT, 12, '0'))::UUID AS visit_id,
    ('00000000-0000-4000-8000-' || LPAD(visitor::TEXT, 12, '0'))::UUID AS visitor_id,
    ROW_NUMBER() OVER (PARTITION BY visitor ORDER BY started_at, number) AS visit_number,
    started_at, started_at AS last_seen_at, 0 AS visit_duration_seconds,
    '/' AS landing_path, 'https://google.com/' AS referrer_url, 'google.com' AS referrer_host,
    'paid' AS traffic_source, gclid, ad_code, network_code, matched_keyword, match_type,
    is_bot, NULL::TEXT AS bot_name, NULL::TEXT AS bot_category
  FROM fixture_visits
),
site_visits AS (
  SELECT visit_id AS id, visitor_id, NULL::TEXT AS user_agent, 'unknown' AS device_type,
    NULL::BOOLEAN AS is_webdriver, NULL::TEXT AS location_country_code,
    NULL::TEXT AS location_region_code
  FROM visit_ledger
),
analytics_excluded_visitors AS (
  SELECT visitor_id FROM visit_ledger WHERE visit_id = '${uuid(14)}'::UUID
),
site_page_views AS (
  SELECT visit_id AS id, visit_id, '/' AS path, started_at AS viewed_at, 10 AS active_seconds
  FROM visit_ledger
),
site_visit_events AS (
  SELECT visit_id AS id, visit_id, 'enquiry_sent' AS event_type,
    started_at + INTERVAL '1 minute' AS occurred_at, visit_id AS page_view_id,
    '{}'::JSONB AS properties, 'server' AS source
  FROM visit_ledger WHERE visit_id IN (${[2, 3, 4, 11, 13, 15].map((id) => `'${uuid(id)}'::UUID`).join(",")})
),`;

function fixtureDatabase(sql, excludedIds = []) {
  const exclusionsSql = `analytics_excluded_enquiries AS (
    SELECT id AS event_id FROM site_visit_events
    WHERE id = ANY(ARRAY[${excludedIds.map((id) => `'${uuid(id)}'::UUID`).join(",")}]::UUID[])
  ),`;
  return {
    async query(query, parameters) {
      const [rows] = await sql.transaction([
        sql.query(fixtureSql + exclusionsSql + query.replace(/^\s*WITH/, ""), parameters),
      ], { readOnly: true });
      return rows;
    },
  };
}

test("repeat attribution survives report filters and retains enquiry and journey activity", async () => {
  const preview = parseEnv(await readFile(new URL("../../.env.preview.local", import.meta.url), "utf8"));
  assert.ok(preview.DATABASE_URL, "Configure Preview DATABASE_URL in .env.preview.local before running test:database.");
  const sql = neon(preview.DATABASE_URL);
  const database = fixtureDatabase(sql);

  const daily = await readAnalytics({ type: "daily", date: "2026-09-01" }, database);
  const source = (id) => daily.visits.find((visit) => visit.id === uuid(id))?.trafficSource;
  // Previous month, another browser, nullable fields/tied timestamps, bot and excluded origins.
  for (const id of [2, 3, 11, 13, 15]) assert.equal(source(id), "repeat_paid", `visit ${id}`);
  // Changed ad/network/keyword/match type, missing GCLID, and the first tied timestamp.
  for (const id of [4, 5, 6, 7, 8, 9, 10]) assert.equal(source(id), "paid", `visit ${id}`);
  assert.equal(daily.visits.length, 12);
  assert.equal(daily.visits.find((visit) => visit.id === uuid(2)).pageViews.length, 1);

  const history = await readAnalytics({ type: "visitor", visitorId: uuid(1) }, database);
  assert.deepEqual(history.visits.map((visit) => visit.trafficSource), ["repeat_paid", "paid"]);
  const otherBrowser = await readAnalytics({ type: "visitor", visitorId: uuid(2) }, database);
  assert.equal(otherBrowser.visits[0].trafficSource, "repeat_paid");

  const monthly = await readAnalytics({ type: "monthly", month: "2026-09", includeBots: false }, database);
  assert.equal(monthly.paidVisits, 7);
  assert.equal(monthly.repeatPaidVisits, 5);
  assert.equal(monthly.paidAttributedEnquiries, 6);
  assert.equal(monthly.paidVisitsWithEnquiry, 2);
  assert.equal(monthly.visits.filter((visit) => visit.trafficSource === "repeat_paid").length, 5);

  const range = { startDate: "2026-09-01", endDate: "2026-09-01", includeBots: false };
  const keywords = await readAnalytics({ type: "keywords", ...range }, database);
  assert.equal(keywords.totalPaidVisits, 7);
  assert.equal(keywords.totalRepeatPaidVisits, 5);
  assert.equal(keywords.totalPageViews, 12);
  assert.equal(keywords.totalActiveSeconds, 120);
  assert.equal(keywords.totalEnquiryVisits, 6);
  assert.equal(keywords.taggedVisits, 10);
  assert.equal(keywords.keywords.find((row) => row.keyword === "counselling").repeatPaidVisits, 4);

  const referrers = await readAnalytics({ type: "referrers", ...range }, database);
  const repeats = referrers.referrers.find((row) => row.referrer === "google.com (repeat paid)");
  assert.equal(repeats.visits, 5);
  assert.equal(repeats.pageViews, 5);
  assert.equal(repeats.enquiryVisits, 5);
  assert.equal(referrers.referrers.find((row) => row.referrer === "google.com (paid)").visits, 7);
  assert.equal(referrers.totalVisits, 12);

  for (const includeBots of [false, true]) {
    const extended = await readAnalytics({
      type: "keywords", ...range, startDate: "2026-08-31", includeBots,
    }, database);
    assert.equal(extended.totalPaidVisits, includeBots ? 9 : 8);
    assert.equal(extended.totalRepeatPaidVisits, 5);
  }
});

test("individual exclusions remove enquiry credit across reports but preserve visits and journey events", async () => {
  const preview = parseEnv(await readFile(new URL("../../.env.preview.local", import.meta.url), "utf8"));
  assert.ok(preview.DATABASE_URL);
  const sql = neon(preview.DATABASE_URL);
  const database = fixtureDatabase(sql, [4, 11]);
  const selection = { type: "monthly", month: "2026-09", includeBots: false };
  const monthly = await readAnalytics(selection, database);
  assert.equal(monthly.paidVisits, 7);
  assert.equal(monthly.repeatPaidVisits, 5);
  assert.equal(monthly.paidAttributedEnquiries, 4);
  assert.equal(monthly.paidVisitsWithEnquiry, 0);
  assert.equal(monthly.visits.flatMap((visit) => visit.events).filter((event) => event.isEnquiryExcluded).length, 2);
  assert.equal(monthly.visits.length, 6);
  const history = await readAnalytics({ type: "visitor", visitorId: uuid(4) }, database);
  assert.equal(history.visits[0].events[0].isEnquiryExcluded, true);
  assert.equal(history.visits[0].pageViews.length, 1);

  const range = { startDate: "2026-09-01", endDate: "2026-09-01", includeBots: false };
  const keywords = await readAnalytics({ type: "keywords", ...range }, database);
  const referrers = await readAnalytics({ type: "referrers", ...range }, database);
  assert.equal(keywords.totalEnquiryVisits, 4);
  assert.equal(keywords.totalPageViews, 12);
  assert.equal(keywords.totalPaidVisits, 7);
  assert.equal(referrers.totalEnquiryVisits, 4);
  assert.equal(referrers.totalVisits, 12);

  const restored = await readAnalytics(selection, fixtureDatabase(sql));
  assert.equal(restored.paidAttributedEnquiries, 6);
  assert.equal(restored.paidVisitsWithEnquiry, 2);
});
