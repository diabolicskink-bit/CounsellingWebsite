import assert from "node:assert/strict";
import { test } from "node:test";
import { format } from "node:util";
import { createAnalyticsEnquiryExclusionsHandler } from "../../../api/analytics/enquiry-exclusions.ts";
import { createAnalyticsExclusionsHandler } from "../../../api/analytics/exclusions.ts";
import { AnalyticsDataUnavailableError } from "../../../src/server/reporting/database.ts";
import { readExcludedEnquiries, setEnquiryExclusion } from "../../../src/server/reporting/enquiry-exclusions.ts";
import { readExcludedVisitors, setVisitorExclusion } from "../../../src/server/reporting/exclusions.ts";
import { isAnalyticsApiResponseOfType, matchesExclusionUpdate } from "../../../src/shared/reporting/validation.ts";
import { createResponse } from "../support/http-response.mjs";

const visitorId = "114ba8f9-96f8-41e1-a301-15112400759e";
const eventId = "21ed6eca-8270-461e-bf7a-ea3a63e4d3ac";
const excludedAt = "2026-09-01T04:00:00.000Z";
const visitorUpdate = { visitorId, excluded: true };
const enquiryUpdate = { eventId, excluded: true };

function put(body) {
  return { body, headers: { "content-type": "application/json" }, method: "PUT" };
}

async function invoke(handler, request, status = 200) {
  const { response, result } = createResponse();
  await handler(request, response);
  assert.equal(result.statusCode, status, JSON.stringify(request));
  assert.equal(result.headers["cache-control"], "private, no-store");
  return result.body;
}

test("exclusion lists expose summary and journey IDs without private visit details", async context => {
  const visitor = {
    visitorId, excludedAt, totalVisits: 4,
    firstSeenAt: "2026-08-01T01:00:00.000Z", latestSeenAt: "2026-08-16T02:00:00.000Z",
  };
  const enquiry = {
    eventId, visitorId, excludedAt, isVisitorExcluded: true, eventType: "enquiry_sent",
    occurredAt: "2026-08-15T03:00:00.000Z", visitId: "1a560836-220d-4d33-a05e-5f364891f9cb",
  };
  const update = context.mock.fn();
  const visitors = createAnalyticsExclusionsHandler(() => readExcludedVisitors({
    query: async () => [{ ...visitor, totalVisits: "4", userAgent: "private" }],
  }), update);
  const enquiries = createAnalyticsEnquiryExclusionsHandler(() => readExcludedEnquiries({
    query: async () => [{ ...enquiry, excludedAt: new Date(excludedAt), userAgent: "private" }],
  }), update);

  const visitorList = await invoke(visitors, { method: "GET" });
  const enquiryList = await invoke(enquiries, { method: "GET" });
  assert.equal(isAnalyticsApiResponseOfType(visitorList, "excluded"), true);
  assert.equal(isAnalyticsApiResponseOfType(enquiryList, "excludedEnquiries"), true);
  assert.deepEqual(visitorList.data.visitors, [visitor]);
  assert.deepEqual(enquiryList.data.enquiries, [enquiry]);
  assert.equal(update.mock.callCount(), 0);
});

test("visitor exclusions can be set and restored only for the requested visitor", async () => {
  const updates = [];
  const database = {
    async query(_sql, parameters) {
      updates.push(parameters);
      return [{ visitorExists: true, isExcluded: parameters[1] }];
    },
  };
  const handler = createAnalyticsExclusionsHandler(
    assert.fail, (id, excluded) => setVisitorExclusion(id, excluded, database),
  );

  const excluded = await invoke(handler, put(visitorUpdate));
  const restored = await invoke(handler, put({ visitorId, excluded: false }));
  assert.deepEqual(updates, [[visitorId, true], [visitorId, false]]);
  assert.equal(matchesExclusionUpdate(excluded, "visitorId", visitorId, true), true);
  assert.equal(matchesExclusionUpdate(restored, "visitorId", visitorId, false), true);
  assert.equal(matchesExclusionUpdate(restored, "visitorId", "another-visitor", false), false);

  database.query = async () => [{ visitorExists: false, isExcluded: false }];
  await invoke(handler, put(visitorUpdate), 404);
});

test("individual exclusions set and restore the canonical enquiry ID independently of visitor exclusions", async () => {
  const updates = [];
  const database = {
    async query(_sql, parameters) {
      updates.push(parameters);
      return [{ enquiryExists: true, isExcluded: parameters[1] }];
    },
  };
  const handler = createAnalyticsEnquiryExclusionsHandler(
    assert.fail, (id, excluded) => setEnquiryExclusion(id, excluded, database),
  );

  for (const excluded of [true, false]) {
    const body = await invoke(handler, put(JSON.stringify({ eventId: eventId.toUpperCase(), excluded })));
    assert.equal(matchesExclusionUpdate(body, "eventId", eventId, excluded), true);
    assert.equal(matchesExclusionUpdate(body, "visitorId", eventId, excluded), false);
    assert.equal(matchesExclusionUpdate(body, "eventId", eventId, !excluded), false);
  }
  assert.deepEqual(updates, [[eventId, true], [eventId, false]]);

  database.query = async () => [{ enquiryExists: false, isExcluded: true }];
  await invoke(handler, put(enquiryUpdate), 404);
});

test("the shared exclusion parser requires one valid ID and an explicit boolean in bounded JSON", async context => {
  const update = context.mock.fn();
  const handler = createAnalyticsExclusionsHandler(assert.fail, update);
  for (const body of [
    "{", { visitorId }, { ...visitorUpdate, visitorId: "invalid" },
    { ...visitorUpdate, excluded: "false" }, { ...visitorUpdate, extra: true },
  ]) {
    await invoke(handler, put(body), 400);
  }
  await invoke(handler, { ...put(visitorUpdate), headers: { "content-type": "text/plain" } }, 415);
  await invoke(handler, put("é".repeat(513)), 413);
  assert.equal(update.mock.callCount(), 0);
});

for (const [name, createHandler, valid, wrongTarget] of [
  ["visitor", createAnalyticsExclusionsHandler, visitorUpdate, enquiryUpdate],
  ["enquiry", createAnalyticsEnquiryExclusionsHandler, enquiryUpdate, visitorUpdate],
]) {
  test(`${name} exclusions reject unsupported methods, query filters and wrong ID types before storage`, async context => {
    const read = context.mock.fn();
    const update = context.mock.fn();
    const handler = createHandler(read, update);

    await invoke(handler, { method: "DELETE" }, 405);
    await invoke(handler, { method: "GET", query: valid }, 400);
    await invoke(handler, { ...put(valid), query: valid }, 400);
    await invoke(handler, put(wrongTarget), 400);
    assert.equal(read.mock.callCount(), 0);
    assert.equal(update.mock.callCount(), 0);
  });

  test(`${name} exclusion failures keep database errors out of responses and logs`, async context => {
    const errors = [];
    context.mock.method(console, "error", (...args) => errors.push(format(...args)));
    const handler = createHandler(
      async () => { throw new AnalyticsDataUnavailableError(); },
      async () => { throw new Error("postgres://user:password@private-host/database"); },
    );
    await invoke(handler, { method: "GET" }, 503);
    const body = await invoke(handler, put(valid), 500);
    assert.equal(typeof body.error, "string");
    assert.doesNotMatch(JSON.stringify([body, errors]), /password|private-host/);
  });
}
