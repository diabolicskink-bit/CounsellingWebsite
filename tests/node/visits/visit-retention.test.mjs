import assert from "node:assert/strict";
import { test } from "node:test";
import { createVisitRetentionHandler } from "../../../api/visit-retention.ts";
import { VisitDatabaseConfigurationError } from "../../../src/server/visit-database.ts";
import { deleteExpiredVisitData } from "../../../src/server/visits/retention.ts";
import { createResponse } from "../support/http-response.mjs";
import { captureLogs } from "./fixtures.mjs";

const secret = "test-retention-secret";
const authorized = { method: "GET", headers: { authorization: `Bearer ${secret}` } };

async function invoke(handler, request = authorized) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.headers["cache-control"], "no-store");
  return result;
}

test("only an authenticated GET can start retention cleanup", async (context) => {
  const logs = captureLogs(context);
  const cleanup = context.mock.fn();
  const handler = createVisitRetentionHandler(cleanup, () => secret);
  const missingSecret = createVisitRetentionHandler(cleanup, () => undefined);

  assert.equal((await invoke(missingSecret)).statusCode, 500);
  assert.equal((await invoke(handler, { method: "GET" })).statusCode, 401);
  assert.equal((await invoke(handler, {
    method: "GET", headers: { authorization: "Bearer test-retention-secrex" },
  })).statusCode, 401);
  assert.equal((await invoke(handler, { ...authorized, method: "POST" })).statusCode, 405);
  assert.equal(cleanup.mock.callCount(), 0);
  assert.doesNotMatch(logs.join("\n"), /test-retention-/);
});

test("retention targets visits older than twelve months and returns only deletion counts", async (context) => {
  captureLogs(context);
  const query = context.mock.fn(async () => [
    { exclusionsDeleted: 1, pageViewsDeleted: "8", visitsDeleted: 3, visitorId: "private" },
  ]);
  const handler = createVisitRetentionHandler(() => deleteExpiredVisitData({ query }), () => secret);
  const result = await invoke(handler);

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { ok: true, exclusionsDeleted: 1, pageViewsDeleted: 8, visitsDeleted: 3 });
  assert.equal(query.mock.callCount(), 1);
  // This local guard checks the destructive statement without executing it.
  const sql = query.mock.calls[0].arguments[0].replace(/\s+/g, " ");
  assert.match(sql, /CURRENT_TIMESTAMP - INTERVAL '12 months'/i);
  assert.match(sql, /started_at < cutoff\.expires_before/i);
  assert.match(sql, /WHERE visits\.id = expired_visits\.id/i);
});

test("retention rejects invalid deletion counts and keeps storage failures private", async (context) => {
  const logs = captureLogs(context);
  for (const cleanup of [
    () => deleteExpiredVisitData({
      query: async () => [{ exclusionsDeleted: 0, pageViewsDeleted: -1, visitsDeleted: 1 }],
    }),
    async () => { throw new VisitDatabaseConfigurationError(); },
    async () => { throw new Error("postgres://user:password@private-host/database"); },
  ]) {
    const result = await invoke(createVisitRetentionHandler(cleanup, () => secret));
    assert.equal(result.statusCode, 500);
    assert.doesNotMatch(JSON.stringify(result.body), /password|private-host|DATABASE_URL|test-retention-/);
  }
  assert.doesNotMatch(logs.join("\n"), /password|private-host|test-retention-/);
});
