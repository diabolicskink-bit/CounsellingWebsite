import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryFailureMessage } from "../../../src/shared/enquiry/contact.ts";
import { analyticsContext, generalEnquiry, submitEnquiry } from "./handler-fixtures.mjs";

const trackedEnquiry = { ...generalEnquiry, ...analyticsContext };

function assertTrackedEvents(events, outcome, properties) {
  const attribution = {
    source: "server",
    pageViewId: analyticsContext.analyticsPageViewId,
    visitId: analyticsContext.analyticsVisitId,
  };
  // Only attribution and the controlled outcome may leave the enquiry handler for analytics.
  assert.deepEqual(events.map(({ eventId, ...event }) => event), [
    { ...attribution, eventType: "enquiry_submit_attempted", properties: {} },
    { ...attribution, eventType: outcome, properties },
  ]);
  assert.ok(events.every(({ eventId }) => /^[0-9a-f-]{36}$/i.test(eventId)));
  assert.notEqual(events[0].eventId, events[1].eventId);
}

test("records the attempt and successful send against the visit without enquiry contents", async () => {
  const { events, background } = await submitEnquiry(trackedEnquiry);
  await Promise.all(background);
  assertTrackedEvents(events, "enquiry_sent", {});
});

test("provider rejection exposes only a public fallback and a controlled analytics reason", async () => {
  const { result, events, background } = await submitEnquiry(trackedEnquiry, {
    fetch: async () => new Response("quota exceeded", { status: 429 }),
  });
  await Promise.all(background);

  assert.equal(result.statusCode, 502);
  assert.deepEqual(result.body, { error: enquiryFailureMessage });
  assertTrackedEvents(events, "enquiry_failed", { reason: "email_provider" });
});

test("invalid tracking IDs never prevent delivery and only valid visits are attributed", async () => {
  const invalidVisit = await submitEnquiry({ ...trackedEnquiry, analyticsVisitId: "not-a-visit" });
  assert.equal(invalidVisit.result.statusCode, 200);
  assert.equal(invalidVisit.deliveries.length, 1);
  assert.deepEqual(invalidVisit.events, []);

  const invalidPage = await submitEnquiry({ ...trackedEnquiry, analyticsPageViewId: "not-a-page-view" });
  await Promise.all(invalidPage.background);
  assert.equal(invalidPage.result.statusCode, 200);
  assert.equal(invalidPage.deliveries.length, 1);
  assert.equal(invalidPage.events.length, 2);
  for (const event of invalidPage.events) {
    assert.equal(event.pageViewId, null);
    assert.equal(event.visitId, analyticsContext.analyticsVisitId);
  }
});

test("analytics failure leaves delivery intact and database details out of logs", async () => {
  const { result, deliveries, warnings, background } = await submitEnquiry(trackedEnquiry, {
    recordVisitEvent: async () => { throw new Error("private analytics database detail"); },
  });
  await Promise.all(background);

  assert.equal(result.statusCode, 200);
  assert.equal(deliveries.length, 1);
  assert.ok(warnings.length > 0);
  assert.doesNotMatch(JSON.stringify(warnings), /private analytics database detail/);
});

test("a slow attempt write delays the sent event without blocking email delivery", async () => {
  const attempt = Promise.withResolvers();
  const recorded = [];
  const { result, deliveries, background } = await submitEnquiry(trackedEnquiry, {
    recordVisitEvent: async ({ eventType }) => {
      recorded.push(eventType);
      if (eventType === "enquiry_submit_attempted") await attempt.promise;
    },
  });

  assert.equal(result.statusCode, 200);
  assert.equal(deliveries.length, 1);
  assert.deepEqual(recorded, ["enquiry_submit_attempted"]);
  assert.ok(background.length > 0);

  attempt.resolve();
  await Promise.all(background);
  assert.deepEqual(recorded, ["enquiry_submit_attempted", "enquiry_sent"]);
});
