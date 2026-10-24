// The migration and writes target temporary tables in one transaction, never retained data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";
import { getTransactionalStatements } from "../../database/migrate.mjs";
import { setEnquiryExclusionSql } from "../../src/server/reporting/enquiry-exclusions.ts";

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

test("exclusion writes are idempotent, accept only enquiries, restore events and cascade on retention", async () => {
  const preview = parseEnv(await readFile(new URL("../../.env.preview.local", import.meta.url), "utf8"));
  assert.ok(preview.DATABASE_URL, "Configure Preview DATABASE_URL in .env.preview.local before running test:database.");
  const sql = neon(preview.DATABASE_URL);
  const migration = await readFile(new URL("../../database/migrations/0013_create_analytics_enquiry_exclusions.sql", import.meta.url), "utf8");
  const temporaryMigration = migration
    .replace("CREATE TABLE analytics_excluded_enquiries", "CREATE TEMP TABLE analytics_excluded_enquiries")
    .replace(/\r?\n\);/, "\n) ON COMMIT DROP;");
  const commands = [];
  const add = (query, parameters = []) => {
    commands.push(sql.query(query, parameters));
    return commands.length - 1;
  };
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
