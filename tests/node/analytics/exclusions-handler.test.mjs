import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalyticsExclusionsHandler } from "../../../api/analytics/exclusions.ts";
import { matchesExclusionUpdate } from "../../../src/contracts/analyticsContract.ts";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import { UnknownAnalyticsVisitorError } from "../../../src/server/reporting/exclusions.ts";
import { createResponse } from "../support/http-response.mjs";

const visitorId = "114ba8f9-96f8-41e1-a301-15112400759e";
const validUpdate = { excluded: true, visitorId };
const readEmptyList = async () => ({ type: "excluded", visitors: [] });

function putRequest(body, headers = {}) {
  return {
    body,
    headers: { "content-type": "application/json", ...headers },
    method: "PUT",
  };
}

async function invoke(handler, request) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  return result;
}

test("lists excluded visitors without changing exclusions", async (context) => {
  const update = context.mock.fn();
  const handler = createAnalyticsExclusionsHandler(readEmptyList, update);

  const result = await invoke(handler, { method: "GET", query: {} });

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { data: { type: "excluded", visitors: [] } });
  assert.equal(update.mock.callCount(), 0);
});

test("sets and removes exclusions with the exact JSON contract", async () => {
  const updates = [];
  const handler = createAnalyticsExclusionsHandler(
    readEmptyList,
    async (selectedVisitorId, excluded) => {
      updates.push({ excluded, visitorId: selectedVisitorId });
      return { isExcluded: excluded, visitorId: selectedVisitorId };
    },
  );

  const excluded = await invoke(handler, putRequest(validUpdate));
  const restored = await invoke(handler, putRequest(
    JSON.stringify({ visitorId, excluded: false }),
    { "content-type": "application/json; charset=utf-8" },
  ));

  assert.deepEqual(updates, [
    { excluded: true, visitorId },
    { excluded: false, visitorId },
  ]);
  assert.equal(excluded.statusCode, 200);
  assert.equal(restored.statusCode, 200);
  assert.deepEqual(excluded.body, { data: { isExcluded: true, visitorId } });
  assert.deepEqual(restored.body, { data: { isExcluded: false, visitorId } });
  assert.equal(matchesExclusionUpdate(excluded.body, "visitorId", visitorId, true), true);
  assert.equal(matchesExclusionUpdate(restored.body, "visitorId", visitorId, false), true);
  assert.equal(matchesExclusionUpdate(restored.body, "visitorId", "another-visitor", false), false);
});

test("requires exactly a visitor ID and a boolean exclusion flag", async (context) => {
  const update = context.mock.fn();
  const handler = createAnalyticsExclusionsHandler(readEmptyList, update);
  const invalidBodies = [
    undefined, null, [], false, 42, "{", "null", "[]", "false", "42", '"text"',
    { visitorId },
    { ...validUpdate, visitorId: "invalid" },
    { ...validUpdate, excluded: "false" },
    { ...validUpdate, extra: true },
  ];

  for (const body of invalidBodies) {
    const result = await invoke(handler, putRequest(body));
    assert.equal(result.statusCode, 400, JSON.stringify(body));
  }

  assert.equal(update.mock.callCount(), 0);
});

test("rejects invalid requests before reading or updating exclusions", async (context) => {
  const read = context.mock.fn();
  const update = context.mock.fn();
  const handler = createAnalyticsExclusionsHandler(read, update);
  const cases = [
    { expectedStatus: 415, request: putRequest(validUpdate, { "content-type": "text/plain" }) },
    { expectedStatus: 400, request: putRequest(validUpdate, { "content-length": "1e2" }) },
    { expectedStatus: 400, request: putRequest(validUpdate, { "Content-Length": ["64", "2048"] }) },
    { expectedStatus: 413, request: putRequest(validUpdate, { "content-length": "1025" }) },
    { expectedStatus: 413, request: putRequest("\u00e9".repeat(513), { "content-length": "0" }) },
    { expectedStatus: 413, request: putRequest({ ...validUpdate, visitorId: "x".repeat(1024) }) },
    { expectedStatus: 400, request: { method: "GET", query: { limit: "1" } } },
    { expectedStatus: 400, request: { ...putRequest(validUpdate), query: { limit: "1" } } },
    { expectedStatus: 405, request: { method: "DELETE" } },
  ];

  for (const { expectedStatus, request } of cases) {
    const result = await invoke(handler, request);
    assert.equal(result.statusCode, expectedStatus, JSON.stringify(request));

    if (expectedStatus === 405) {
      assert.equal(result.headers.allow, "GET, PUT");
    }
  }

  assert.equal(read.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
});

test("returns not found when an exclusion targets an unknown visitor", async () => {
  const handler = createAnalyticsExclusionsHandler(readEmptyList, async () => {
    throw new UnknownAnalyticsVisitorError();
  });
  const unknown = await invoke(handler, putRequest(validUpdate));

  assert.equal(unknown.statusCode, 404);
  assert.deepEqual(unknown.body, { error: "Analytics exclusions are unavailable." });
});

test("keeps read and update failures generic", async (context) => {
  const errors = [];
  context.mock.method(
    console,
    "error",
    (...args) => errors.push(args.map(String).join(" ")),
  );
  const handler = createAnalyticsExclusionsHandler(
    async () => { throw new AnalyticsDataUnavailableError(); },
    async () => { throw new Error("postgres://user:password@private-host/database"); },
  );

  const unavailableResult = await invoke(handler, { method: "GET" });
  const failedResult = await invoke(handler, putRequest(validUpdate));

  assert.equal(unavailableResult.statusCode, 503);
  assert.deepEqual(unavailableResult.body, { error: "Analytics exclusions are unavailable." });
  assert.equal(failedResult.statusCode, 500);
  assert.deepEqual(failedResult.body, { error: "Analytics exclusions are unavailable." });
  assert.doesNotMatch(JSON.stringify(errors), /password|private-host/);
});
