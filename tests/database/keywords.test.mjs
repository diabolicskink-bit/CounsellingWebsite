// Runs the real query against synthetic Preview CTEs; no retained data is read or changed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isAnalyticsReport } from "../../src/contracts/analyticsContract.ts";
import { readAnalytics } from "../../src/server/reporting/reader.ts";
import { createFixtureDatabase, getPreviewSql } from "./preview.mjs";

const fixtureSql = `WITH
visit_ledger AS (
  SELECT
    visit_id,
    visit_id AS visitor_id,
    1 AS visit_number,
    CASE WHEN visit_id = 7 THEN '2026-09-18T02:00:00Z'::TIMESTAMPTZ
      ELSE '2026-09-17T02:00:00Z'::TIMESTAMPTZ END AS started_at,
    FALSE AS is_bot,
    'paid' AS traffic_source,
    visit_id::TEXT AS gclid,
    NULL::TEXT AS ad_code,
    NULL::TEXT AS network_code,
    CASE WHEN visit_id = 7 THEN NULL ELSE 'counselling' END AS matched_keyword,
    'e' AS match_type
  FROM GENERATE_SERIES(1, 7) AS visits(visit_id)
),
analytics_excluded_visitors AS (
  SELECT NULL::INTEGER AS visitor_id WHERE FALSE
),
site_page_views AS (
  SELECT visit_id, 10 AS active_seconds
  FROM visit_ledger CROSS JOIN GENERATE_SERIES(1, 2)
),
fixture_events(visit_id, event_type) AS (
  VALUES
    (1, 'enquiry_sent'),
    (2, 'email_link_clicked'), (2, 'email_link_clicked'),
    (3, 'phone_link_clicked'),
    (4, 'instagram_link_clicked'), (4, 'linkedin_link_clicked'),
    (4, 'consult_cta_clicked'), (4, 'enquiry_started'), (4, 'enquiry_submit_attempted'),
    (5, 'enquiry_failed'),
    (6, 'enquiry_sent'), (6, 'phone_link_clicked'), (6, 'email_link_clicked'),
    (7, 'email_link_clicked')
),
site_visit_events AS (
  SELECT ROW_NUMBER() OVER () AS id, fixture_events.* FROM fixture_events
),
analytics_excluded_enquiries AS (
  SELECT id AS event_id FROM site_visit_events
  WHERE visit_id = 6 AND event_type = 'enquiry_sent'
),`;

test("keyword enquiry visits include all contact channels once, excluding social clicks and incomplete forms", async () => {
  const database = createFixtureDatabase(await getPreviewSql(), fixtureSql);
  const report = await readAnalytics({
    type: "keywords", startDate: "2026-09-17", endDate: "2026-09-18", includeBots: false,
  }, database);

  assert.equal(isAnalyticsReport(report), true);
  assert.equal(report.totalPaidVisits, 7);
  assert.equal(report.taggedVisits, 6);
  assert.equal(report.totalEnquiryVisits, 5);
  assert.equal(report.taggedEnquiryVisits, 4);
  assert.equal(report.totalPageViews, 14);
  assert.equal(report.totalActiveSeconds, 140);
  assert.equal(report.keywords.length, 1);
  assert.equal(report.keywords[0].visits, 6);
  assert.equal(report.keywords[0].enquiryVisits, 4);
  assert.equal(report.keywords[0].pageViews, 12);
  assert.equal(report.keywords[0].activeSeconds, 120);
});

test("untagged paid visits retain their activity and enquiries without a keyword row", async () => {
  const database = createFixtureDatabase(await getPreviewSql(), fixtureSql);
  const report = await readAnalytics({
    type: "keywords", startDate: "2026-09-18", endDate: "2026-09-18", includeBots: false,
  }, database);

  assert.deepEqual(report.keywords, []);
  assert.equal(report.totalPaidVisits, 1);
  assert.equal(report.taggedVisits, 0);
  assert.equal(report.totalEnquiryVisits, 1);
  assert.equal(report.taggedEnquiryVisits, 0);
  assert.equal(report.totalPageViews, 2);
  assert.equal(report.totalActiveSeconds, 20);
});
