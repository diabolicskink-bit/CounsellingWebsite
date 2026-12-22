import assert from "node:assert/strict";
import { test } from "node:test";
import { format } from "node:util";
import { createAnalyticsHandler } from "../../../api/analytics.ts";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import { isAnalyticsApiResponseOfType } from "../../../src/shared/reporting/validation.ts";
import { createResponse } from "../support/http-response.mjs";

async function invoke(handler, request) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  return result;
}

test("the dashboard accepts a response only for the requested report", async () => {
  const handler = createAnalyticsHandler(async selection => ({ ...selection, visits: [] }));

  const result = await invoke(handler, { method: "GET", query: { date: "2026-08-14" } });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.data.date, "2026-08-14");
  assert.equal(isAnalyticsApiResponseOfType(result.body, "daily"), true);
  assert.equal(isAnalyticsApiResponseOfType(result.body, "keywords"), false);
});

test("rejects unsupported methods and mixed selections before reading", async context => {
  const read = context.mock.fn();
  const handler = createAnalyticsHandler(read);
  const post = await invoke(handler, { method: "POST" });
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.allow, "GET");

  const mixed = await invoke(handler, {
    method: "GET",
    query: { date: "2026-08-14", month: "2026-08" },
  });
  assert.equal(mixed.statusCode, 400);
  assert.equal(read.mock.callCount(), 0);
});

test("keeps unavailable and unexpected reader failures generic", async context => {
  const errors = [];
  context.mock.method(console, "error", (...args) => errors.push(format(...args)));

  for (const [error, statusCode] of [
    [new AnalyticsDataUnavailableError(), 503],
    [new Error("postgres://user:password@private-host/database"), 500],
  ]) {
    const handler = createAnalyticsHandler(async () => { throw error; });
    const result = await invoke(handler, { method: "GET", query: {} });

    assert.equal(result.statusCode, statusCode);
    assert.equal(typeof result.body.error, "string");
    assert.equal(isAnalyticsApiResponseOfType(result.body, "daily"), false);
    assert.doesNotMatch(JSON.stringify(result.body), /password|private-host/);
  }

  assert.doesNotMatch(errors.join(" "), /password|private-host/);
});
