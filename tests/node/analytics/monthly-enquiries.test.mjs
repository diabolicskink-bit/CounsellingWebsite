import assert from "node:assert/strict";
import { test } from "node:test";
import { getMonthlyEnquiries } from "../../../src/dashboard/analytics/reports/monthlyEnquiries.ts";

function event(id, eventType, overrides = {}) {
  return {
    id,
    eventType,
    occurredAt: "2026-09-10T02:00:00Z",
    isEnquiryExcluded: false,
    ...overrides,
  };
}

test("monthly rows use Perth event boundaries and the bot filter, independently of visit start", () => {
  const visits = [{
    startedAt: "2026-08-31T15:50:00Z",
    isBot: null,
    events: [
      event("before", "enquiry_sent", { occurredAt: "2026-08-31T15:59:59.999Z" }),
      event("start", "enquiry_sent", { occurredAt: "2026-08-31T16:00:00Z" }),
      event("last", "phone_link_clicked", { occurredAt: "2026-09-30T15:59:59.999Z" }),
      event("after", "email_link_clicked", { occurredAt: "2026-09-30T16:00:00Z" }),
      event("social", "instagram_link_clicked"),
    ],
  }, {
    isBot: true,
    events: [event("bot", "email_link_clicked")],
  }];

  const result = getMonthlyEnquiries(visits, "2026-09", false);
  assert.deepEqual(result.rows.map(({ visitEvent }) => visitEvent.id), ["last", "start"]);
  assert.deepEqual(result.summary, { enquiries: 2, form: 1, phone: 1, email: 0 });
  assert.equal(result.excludedCount, 0);
  assert.equal(result.rows[0].visit, visits[0]);

  const withBots = getMonthlyEnquiries(visits, "2026-09", true);
  assert.deepEqual(withBots.rows.map(({ visitEvent }) => visitEvent.id), ["last", "bot", "start"]);
  assert.deepEqual(withBots.summary, { enquiries: 3, form: 1, phone: 1, email: 1 });
});

test("excluded enquiries and failed sends remain reviewable without inflating channel counts", () => {
  const visits = [{
    isBot: false,
    events: [
      event("sent", "enquiry_sent"),
      event("phone", "phone_link_clicked"),
      event("email", "email_link_clicked"),
      event("excluded-email", "email_link_clicked", { isEnquiryExcluded: true }),
      event("failed", "enquiry_failed"),
    ],
  }];
  const result = getMonthlyEnquiries(visits, "2026-09", false);
  assert.equal(result.rows.length, 5);
  assert.equal(result.excludedCount, 1);
  assert.deepEqual(result.summary, { enquiries: 3, form: 1, phone: 1, email: 1 });

  const restored = getMonthlyEnquiries(visits.map((visit) => ({
    ...visit,
    events: visit.events.map((visitEvent) => ({ ...visitEvent, isEnquiryExcluded: false })),
  })), "2026-09", false);
  assert.equal(restored.rows.length, 5);
  assert.equal(restored.excludedCount, 0);
  assert.deepEqual(restored.summary, { enquiries: 4, form: 1, phone: 1, email: 2 });
  assert.equal(visits[0].events[3].isEnquiryExcluded, true, "deriving a report must not change its source events");
});
