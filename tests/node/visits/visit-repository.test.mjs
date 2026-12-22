import assert from "node:assert/strict";
import { test } from "node:test";
import { getVisitDatabase, VisitDatabaseConfigurationError } from "../../../src/server/visit-database.ts";
import {
  deleteEmptyVisitSql,
  PageViewIdentityConflictError,
  recordVisitObservation,
  VisitIdentityConflictError,
} from "../../../src/server/visits/repository.ts";
import { visit } from "./fixtures.mjs";

const observation = {
  ...visit,
  referrerHost: "www.google.com",
  deviceType: "desktop",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  isBot: false,
  botName: null,
  botCategory: null,
  locationCountryCode: "AU",
  locationRegionCode: "WA",
};
const matched = { visitMatched: true, visitInserted: false, pageViewMatched: true, pageViewInserted: false };
const pageConflict = { ...matched, pageViewMatched: false };
const visitConflict = { ...pageConflict, visitMatched: false };

test("requires DATABASE_URL when the default database is requested", (context) => {
  const original = process.env.DATABASE_URL;
  if (original !== undefined) context.after(() => { process.env.DATABASE_URL = original; });
  delete process.env.DATABASE_URL;
  assert.throws(() => getVisitDatabase(), VisitDatabaseConfigurationError);
});

test("a new page view binds the correct visitor, page and paid attribution", async () => {
  const database = {
    async query(_sql, parameters) {
      assert.deepEqual(parameters.slice(0, 12), [
        visit.visitorId, visit.visitId, visit.pageViewId, visit.landingPath, visit.path,
        visit.referrerUrl, observation.referrerHost, visit.gclid, visit.adCode, visit.networkCode,
        visit.matchedKeyword, visit.matchType,
      ]);
      return [{ ...matched, pageViewInserted: true }];
    },
  };
  assert.deepEqual(await recordVisitObservation(observation, database), { pageViewInserted: true });
});

test("a matching page view remains idempotent even if a concurrent insert initially hides it", async () => {
  for (const rows of [[matched], [visitConflict, matched]]) {
    const database = { query: async () => [rows.shift()] };
    assert.deepEqual(await recordVisitObservation(observation, database), { pageViewInserted: false });
  }
});

test("rejects a visit ID associated with another visitor", async () => {
  const database = { query: async () => [visitConflict] };
  await assert.rejects(recordVisitObservation(observation, database), VisitIdentityConflictError);
});

test("a page-view conflict triggers cleanup only for the visit just inserted", async () => {
  for (const visitInserted of [true, false]) {
    const deletions = [];
    const rows = [{ ...pageConflict, visitInserted }, pageConflict];
    const database = {
      async query(sql, parameters) {
        if (sql === deleteEmptyVisitSql) {
          deletions.push(parameters);
          return [];
        }
        return [rows.shift()];
      },
    };
    await assert.rejects(recordVisitObservation(observation, database), PageViewIdentityConflictError);
    assert.deepEqual(deletions, visitInserted ? [[visit.visitorId, visit.visitId]] : []);
  }
});
