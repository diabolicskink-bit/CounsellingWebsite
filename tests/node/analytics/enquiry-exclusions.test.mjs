import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalyticsEnquiryExclusionsHandler } from "../../../api/analytics/enquiry-exclusions.ts";
import {
  isAnalyticsApiResponseOfType,
  matchesExclusionUpdate,
} from "../../../src/contracts/analyticsContract.ts";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import {
  readExcludedEnquiries,
  setEnquiryExclusion,
  setEnquiryExclusionSql,
  UnknownAnalyticsEnquiryError,
} from "../../../src/server/reporting/enquiry-exclusions.ts";
import { createResponse } from "../support/http-response.mjs";

const eventId = "21ed6eca-8270-461e-bf7a-ea3a63e4d3ac";
const validRequest = {
  body: { eventId, excluded: true },
  headers: { "content-type": "application/json" },
  method: "PUT",
};

async function invoke(handler, request = validRequest) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.headers["cache-control"], "private, no-store");
  return result;
}

test("GET returns excluded enquiry summaries with journey IDs and no private visit details", async (context) => {
  const enquiry = {
    eventId,
    eventType: "enquiry_sent",
    excludedAt: "2026-09-01T04:00:00.000Z",
    isVisitorExcluded: true,
    occurredAt: "2026-08-31T03:00:00.000Z",
    visitId: "1a560836-220d-4d33-a05e-5f364891f9cb",
    visitorId: "114ba8f9-96f8-41e1-a301-15112400759e",
  };
  const database = {
    query: async () => [{ ...enquiry, excludedAt: new Date(enquiry.excludedAt), userAgent: "private" }],
  };
  const update = context.mock.fn();
  const handler = createAnalyticsEnquiryExclusionsHandler(() => readExcludedEnquiries(database), update);
  const result = await invoke(handler, { method: "GET" });

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.data.enquiries, [enquiry]);
  assert.equal(isAnalyticsApiResponseOfType(result.body, "excludedEnquiries"), true);
  assert.equal(isAnalyticsApiResponseOfType(result.body, "excluded"), false);
  assert.equal(update.mock.callCount(), 0);
});

test("enquiry exclusions validate and persist both explicit states", async () => {
  const updates = [];
  const database = {
    async query(query, parameters) {
      assert.equal(query, setEnquiryExclusionSql);
      updates.push(parameters);
      return [{ enquiryExists: true, isExcluded: parameters[1] }];
    },
  };
  const handler = createAnalyticsEnquiryExclusionsHandler(
    undefined,
    (id, excluded) => setEnquiryExclusion(id, excluded, database),
  );

  for (const excluded of [true, false]) {
    const result = await invoke(handler, {
      ...validRequest,
      body: JSON.stringify({ eventId: eventId.toUpperCase(), excluded }),
    });
    assert.equal(result.statusCode, 200);
    assert.equal(matchesExclusionUpdate(result.body, "eventId", eventId, excluded), true);
    assert.equal(matchesExclusionUpdate(result.body, "visitorId", eventId, excluded), false);
    assert.equal(matchesExclusionUpdate(result.body, "eventId", eventId, !excluded), false);
    assert.deepEqual(result.body, { data: { eventId, isExcluded: excluded } });
  }
  assert.deepEqual(updates, [[eventId, true], [eventId, false]]);
  for (const body of [null, {}, { data: { eventId, isExcluded: "true" } }]) {
    assert.equal(matchesExclusionUpdate(body, "eventId", eventId, true), false);
  }
});

test("invalid enquiry exclusion requests never reach storage", async (context) => {
  const read = context.mock.fn();
  const update = context.mock.fn();
  const handler = createAnalyticsEnquiryExclusionsHandler(read, update);
  const cases = [
    [{ method: "DELETE" }, 405],
    [{ method: "GET", query: { eventId } }, 400],
    [{ query: { eventId } }, 400],
    [{ body: { visitorId: eventId, excluded: true } }, 400],
    [{ body: { eventId, excluded: "true" } }, 400],
    [{ body: { eventId: "bad-id", excluded: true } }, 400],
    [{ body: { eventId, excluded: true, extra: true } }, 400],
    [{ body: { eventId } }, 400],
    [{ body: "{" }, 400],
    [{ headers: { "content-type": "text/plain" } }, 415],
    [{ body: "é".repeat(513) }, 413],
  ];
  for (const [patch, status] of cases) {
    const result = await invoke(handler, { ...validRequest, ...patch });
    assert.equal(result.statusCode, status, JSON.stringify(patch));
    if (status === 405) assert.equal(result.headers.allow, "GET, PUT");
  }
  assert.equal(read.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
});

test("missing enquiries and malformed database results fail without exposing storage errors", async (context) => {
  const messages = [];
  context.mock.method(console, "error", (...args) => messages.push(args.join(" ")));
  await assert.rejects(setEnquiryExclusion(eventId, true, { query: async () => [] }), TypeError);
  await assert.rejects(setEnquiryExclusion(eventId, true, {
    query: async () => [{ enquiryExists: false, isExcluded: true }],
  }), UnknownAnalyticsEnquiryError);
  for (const [error, status] of [
    [new UnknownAnalyticsEnquiryError(), 404],
    [new AnalyticsDataUnavailableError(), 503],
    [new Error("private database secret"), 500],
  ]) {
    const handler = createAnalyticsEnquiryExclusionsHandler(undefined, async () => { throw error; });
    const result = await invoke(handler);
    assert.equal(result.statusCode, status);
    assert.deepEqual(result.body, { error: "Analytics enquiry exclusions are unavailable." });
  }
  const failedList = await invoke(
    createAnalyticsEnquiryExclusionsHandler(async () => { throw new Error("private database secret"); }),
    { method: "GET" },
  );
  assert.equal(failedList.statusCode, 500);
  assert.deepEqual(failedList.body, { error: "Analytics enquiry exclusions are unavailable." });
  assert.doesNotMatch(messages.join(" "), /secret/);
});
