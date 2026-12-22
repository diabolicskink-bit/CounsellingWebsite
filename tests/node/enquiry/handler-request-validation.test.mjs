import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryFailureMessage } from "../../../src/shared/enquiry/contact.ts";
import { enquiryFieldLimits } from "../../../src/shared/enquiry/contract.ts";
import { analyticsContext, generalEnquiry, jsonHeaders, submitEnquiry } from "./handler-fixtures.mjs";

test("blocks unsupported, oversized and cross-site requests without logging enquiry contents", async () => {
  for (const [status, reason, headers] of [
    [415, "unsupported_content_type", {}],
    [415, "unsupported_content_type", { "content-type": "text/plain" }],
    [413, "body_too_large", { ...jsonHeaders, "content-length": "25601" }],
    [403, "mismatched_referer", {
      ...jsonHeaders, host: "vivecounselling.com.au", referer: "https://attacker.example/private-path",
    }],
  ]) {
    const { result, deliveries, warnings } = await submitEnquiry(generalEnquiry, { headers });
    assert.equal(result.statusCode, status, JSON.stringify(headers));
    assert.deepEqual(result.body, { error: enquiryFailureMessage });
    assert.equal(deliveries.length, 0);
    const log = JSON.stringify(warnings);
    assert.ok(log.includes(reason), reason);
    for (const value of ["private-path", generalEnquiry.message, generalEnquiry.email, generalEnquiry.name]) {
      assert.equal(log.includes(value), false, value);
    }
  }
});

test("invalid enquiries never reach email or analytics", async () => {
  const enquiry = { ...generalEnquiry, ...analyticsContext };
  const booking = { ...enquiry, enquiryType: "booking", availability: "Tuesday", timeZone: "AWST" };
  for (const [reason, body] of [
    ["malformed JSON", "{"],
    ["invalid email", { ...enquiry, email: "not-an-email" }],
    ["empty message", { ...enquiry, message: "" }],
    ["overlong name", { ...enquiry, name: "A".repeat(enquiryFieldLimits.name + 1) }],
    ["missing consult mobile", { ...booking, bookingType: "consult" }],
    ["invalid timezone", { ...booking, bookingType: "appointment", timeZone: "constructor" }],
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
  const { result, deliveries, events } = await submitEnquiry({
    ...generalEnquiry, ...analyticsContext, website: "https://example.com",
  });

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(deliveries.length, 0);
  assert.equal(events.length, 0);
});
