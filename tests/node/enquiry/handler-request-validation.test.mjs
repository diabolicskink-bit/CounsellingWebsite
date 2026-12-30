import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryFailureMessage } from "../../../src/shared/enquiry/contact.ts";
import { enquiryFieldLimits } from "../../../src/shared/enquiry/contract.ts";
import { analyticsContext, consultEnquiry, generalEnquiry, jsonHeaders, submitEnquiry } from "./handler-fixtures.mjs";

const enquiry = { ...generalEnquiry, ...analyticsContext };

test("blocks unsupported, oversized and cross-site requests without logging enquiry contents", async () => {
  const limit = 25 * 1024;
  const oversized = { ...enquiry, extra: "\u00e9".repeat(limit / 2) };
  for (const [status, reason, headers, body = enquiry] of [
    [415, "unsupported_content_type", {}],
    [415, "unsupported_content_type", { "content-type": "text/plain" }],
    [413, "body_too_large", { ...jsonHeaders, "content-length": String(limit + 1) }],
    [413, "body_too_large", jsonHeaders, oversized],
    [403, "mismatched_referer", {
      ...jsonHeaders, host: "vivecounselling.com.au", referer: "https://attacker.example/private-path",
    }],
  ]) {
    const { result, deliveries, events, warnings } = await submitEnquiry(body, { headers });
    assert.equal(result.statusCode, status, JSON.stringify(headers));
    assert.deepEqual(result.body, { error: enquiryFailureMessage });
    assert.equal(deliveries.length, 0);
    assert.equal(events.length, 0);
    const log = JSON.stringify(warnings);
    assert.ok(log.includes(reason), reason);
    for (const value of ["private-path", enquiry.message, enquiry.email, enquiry.name]) {
      assert.equal(log.includes(value), false, value);
    }
  }
});

test("invalid enquiries never reach email or analytics", async () => {
  const consult = { ...consultEnquiry, ...analyticsContext };
  for (const [reason, body] of [
    ["malformed JSON", "{"],
    ["unknown contact path", { ...enquiry, contactPath: "unknown" }],
    ["invalid email", { ...enquiry, email: "not-an-email" }],
    ["comma in reply address", { ...enquiry, email: "alex,bob@example.com" }],
    ["empty message", { ...enquiry, message: "" }],
    ["overlong name", { ...enquiry, name: "A".repeat(enquiryFieldLimits.name + 1) }],
    ["missing consult mobile", { ...consult, mobile: "" }],
    ["missing availability", { ...consult, contactPath: "appointment", availability: "" }],
    ["invalid timezone", { ...consult, timeZone: "constructor" }],
  ]) {
    const { result, deliveries, events } = await submitEnquiry(body);
    assert.equal(result.statusCode, 400, reason);
    assert.equal(typeof result.body.error, "string", reason);
    assert.doesNotMatch(JSON.stringify(result.body), /details|alex@example\.com|Alex Person/);
    assert.equal(deliveries.length, 0, reason);
    assert.equal(events.length, 0, reason);
  }
});

test("honeypot submissions appear successful without sending email or counting an enquiry", async () => {
  const { result, deliveries, events } = await submitEnquiry({ ...enquiry, website: "https://example.com" });

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(deliveries.length, 0);
  assert.equal(events.length, 0);
});
