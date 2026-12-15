import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalyticsEnquiryExclusionsHandler } from "../../../api/analytics/enquiry-exclusions.ts";
import { isAnalyticsEnquiryExclusionUpdateApiResponse } from "../../../src/contracts/analyticsContract.ts";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import {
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
    (id, excluded) => setEnquiryExclusion(id, excluded, database),
  );

  for (const excluded of [true, false]) {
    const result = await invoke(handler, {
      ...validRequest,
      body: JSON.stringify({ eventId: eventId.toUpperCase(), excluded }),
    });
    assert.equal(result.statusCode, 200);
    assert.equal(isAnalyticsEnquiryExclusionUpdateApiResponse(result.body), true);
    assert.deepEqual(result.body, { data: { eventId, isExcluded: excluded } });
  }
  assert.deepEqual(updates, [[eventId, true], [eventId, false]]);
  for (const body of [null, {}, { data: { eventId, isExcluded: "true" } }]) {
    assert.equal(isAnalyticsEnquiryExclusionUpdateApiResponse(body), false);
  }
});

test("invalid enquiry exclusion requests never reach storage", async (context) => {
  const update = context.mock.fn();
  const handler = createAnalyticsEnquiryExclusionsHandler(update);
  const cases = [
    [{ method: "GET" }, 405],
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
    if (status === 405) assert.equal(result.headers.allow, "PUT");
  }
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
    const handler = createAnalyticsEnquiryExclusionsHandler(async () => { throw error; });
    const result = await invoke(handler);
    assert.equal(result.statusCode, status);
    assert.deepEqual(result.body, { error: "Analytics enquiry exclusions are unavailable." });
  }
  assert.doesNotMatch(messages.join(" "), /secret/);
});
