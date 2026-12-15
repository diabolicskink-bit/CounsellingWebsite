// The migration and writes target temporary tables in one transaction, never retained data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { getTransactionalStatements } from "../../database/migrate.mjs";
import { readExcludedEnquiries, setEnquiryExclusionSql } from "../../src/server/reporting/enquiry-exclusions.ts";
import { createFixtureDatabase, getPreviewSql } from "./preview.mjs";

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

test("lists only individually excluded enquiries, newest exclusion first, even for excluded visitors", async () => {
  const fixture = `WITH
    site_visits(id, visitor_id) AS (VALUES
      ('${uuid(10)}'::UUID, '${uuid(20)}'::UUID), ('${uuid(11)}', '${uuid(21)}')
    ),
    site_visit_events(id, visit_id, event_type, occurred_at) AS (VALUES
      ('${uuid(1)}'::UUID, '${uuid(10)}'::UUID, 'enquiry_sent', '2026-08-01T01:00:00Z'::TIMESTAMPTZ),
      ('${uuid(2)}', '${uuid(10)}', 'phone_link_clicked', '2026-08-01T01:01:00Z'),
      ('${uuid(3)}', '${uuid(10)}', 'email_link_clicked', '2026-08-01T01:02:00Z'),
      ('${uuid(4)}', '${uuid(11)}', 'email_link_clicked', '2026-09-01T01:00:00Z')
    ),
    analytics_excluded_visitors(visitor_id) AS (VALUES ('${uuid(20)}'::UUID)),
    analytics_excluded_enquiries(event_id, excluded_at) AS (VALUES
      ('${uuid(1)}'::UUID, '2026-09-04T01:00:00Z'::TIMESTAMPTZ),
      ('${uuid(2)}', '2026-09-02T01:00:00Z'),
      ('${uuid(4)}', '2026-09-03T01:00:00Z')
    )`;
  const report = await readExcludedEnquiries(createFixtureDatabase(await getPreviewSql(), fixture));
  assert.deepEqual(report.enquiries.map(({ eventId, visitId, visitorId, isVisitorExcluded }) =>
    [eventId, visitId, visitorId, isVisitorExcluded]), [
    [uuid(1), uuid(10), uuid(20), true],
    [uuid(4), uuid(11), uuid(21), false],
    [uuid(2), uuid(10), uuid(20), true],
  ]);
});

test("exclusion writes are idempotent, accept only enquiries, restore events and cascade on retention", async () => {
  const sql = await getPreviewSql();
  const migration = await readFile(new URL("../../database/migrations/0013_create_analytics_enquiry_exclusions.sql", import.meta.url), "utf8");
  const temporaryMigration = migration
    .replace("CREATE TABLE analytics_excluded_enquiries", "CREATE TEMP TABLE analytics_excluded_enquiries")
    .replace(/\r?\n\);/, "\n) ON COMMIT DROP;");
  const commands = [];
  const add = (query, parameters = []) => {
    commands.push(sql.query(query, parameters));
    return commands.length - 1;
  };
  add("SET LOCAL search_path = pg_temp, pg_catalog");
  add("CREATE TEMP TABLE site_visit_events (id UUID PRIMARY KEY, event_type TEXT NOT NULL) ON COMMIT DROP");
  for (const statement of getTransactionalStatements(temporaryMigration)) add(statement);
  add(`INSERT INTO site_visit_events VALUES
    ($1, 'enquiry_sent'), ($2, 'email_link_clicked'), ($3, 'phone_link_clicked'), ($4, 'enquiry_failed')`,
  [uuid(1), uuid(2), uuid(3), uuid(4)]);
  const excluded = add(setEnquiryExclusionSql, [uuid(1), true]);
  add(setEnquiryExclusionSql, [uuid(1), true]);
  const single = add("SELECT COUNT(*)::INTEGER AS count FROM analytics_excluded_enquiries");
  add(setEnquiryExclusionSql, [uuid(2), true]);
  add(setEnquiryExclusionSql, [uuid(3), true]);
  const failedSend = add(setEnquiryExclusionSql, [uuid(4), true]);
  const missing = add(setEnquiryExclusionSql, [uuid(5), true]);
  const allChannels = add("SELECT COUNT(*)::INTEGER AS count FROM analytics_excluded_enquiries");
  add("DELETE FROM site_visit_events WHERE id = $1", [uuid(1)]);
  const retained = add("SELECT COUNT(*)::INTEGER AS count FROM analytics_excluded_enquiries");
  const restored = add(setEnquiryExclusionSql, [uuid(2), false]);
  add(setEnquiryExclusionSql, [uuid(2), false]);
  add(setEnquiryExclusionSql, [uuid(3), false]);
  const final = add(`SELECT
    (SELECT COUNT(*)::INTEGER FROM analytics_excluded_enquiries) AS exclusions,
    (SELECT COUNT(*)::INTEGER FROM site_visit_events) AS events`);

  const results = await sql.transaction(commands);
  assert.deepEqual(results[excluded][0], { enquiryExists: true, isExcluded: true });
  assert.equal(results[single][0].count, 1);
  assert.equal(results[failedSend][0].enquiryExists, false);
  assert.equal(results[missing][0].enquiryExists, false);
  assert.equal(results[allChannels][0].count, 3);
  assert.equal(results[retained][0].count, 2);
  assert.deepEqual(results[restored][0], { enquiryExists: true, isExcluded: false });
  assert.deepEqual(results[final][0], { exclusions: 0, events: 3 });
});
