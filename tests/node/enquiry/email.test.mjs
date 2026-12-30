import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryEmail, enquiryFailureMessage } from "../../../src/shared/enquiry/contact.ts";
import { generalEnquiry, jsonHeaders, submitEnquiry } from "./handler-fixtures.mjs";

test("delivers JSON to the configured inbox with server-owned email headers", async () => {
  const payload = {
    ...generalEnquiry,
    from: "other@example.com",
    reply_to: "other@example.com",
    subject: "Untrusted subject",
    to: "other@example.com",
  };
  const { result, deliveries } = await submitEnquiry(JSON.stringify(payload), {
    headers: { ...jsonHeaders, host: "vivecounselling.com.au", origin: "https://vivecounselling.com.au" },
  });

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(deliveries.length, 1);
  const [{ url, method, headers, body: email }] = deliveries;
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(method, "POST");
  assert.equal(headers.Authorization, "Bearer test_resend_key");
  assert.equal(email.from, "Alex Person <no-reply@vivecounselling.com.au>");
  assert.equal(email.to, "inbox@example.com");
  assert.equal(email.reply_to, payload.email);
  assert.ok(email.subject);
  assert.doesNotMatch(email.subject, /Untrusted subject/);
  for (const value of [payload.name, payload.email, payload.message]) {
    assert.ok(email.text.includes(value), value);
  }
});

test("quotes the visitor's name safely and escapes multiline booking details in HTML", async () => {
  const message = "First & second\r\n<script>";
  const availability = "Monday\n<Friday>";
  const { deliveries } = await submitEnquiry({
    email: generalEnquiry.email,
    name: 'Alex "The Great" Person <script>',
    enquiryType: "booking",
    bookingType: "appointment",
    timeZone: "AWST",
    message,
    availability,
  }, {
    environment: {
      ENQUIRY_FROM_EMAIL: "Vive Counselling <no-reply@vivecounselling.com.au>",
      RESEND_API_KEY: "test_resend_key",
    },
  });

  assert.equal(deliveries.length, 1);
  const [{ body: email }] = deliveries;
  assert.equal(email.to, enquiryEmail);
  assert.equal(email.from, '"Alex \\"The Great\\" Person script" <no-reply@vivecounselling.com.au>');
  assert.ok(email.text.includes(message));
  assert.ok(email.text.includes(availability));
  assert.match(email.html, /First &amp; second<br\s*\/?>&lt;script&gt;/);
  assert.match(email.html, /Monday<br\s*\/?>&lt;Friday&gt;/);
  assert.doesNotMatch(email.html, /<script>|<Friday>/);
});

test("missing mail configuration fails before sending and stays out of the public response", async () => {
  const { result, errors, deliveries } = await submitEnquiry(generalEnquiry, { environment: {} });

  assert.equal(result.statusCode, 500);
  assert.deepEqual(result.body, { error: enquiryFailureMessage });
  assert.equal(deliveries.length, 0);
  assert.match(JSON.stringify(errors), /RESEND_API_KEY|ENQUIRY_FROM_EMAIL/);
});

test("network failures keep request details out of the response and logs", async () => {
  const { result, errors } = await submitEnquiry(generalEnquiry, {
    fetch: async () => { throw new Error(`Request failed for ${generalEnquiry.email}`); },
  });

  assert.equal(result.statusCode, 500);
  assert.deepEqual(result.body, { error: enquiryFailureMessage });
  assert.ok(errors.length > 0);
  assert.ok(!JSON.stringify(errors).includes(generalEnquiry.email));
});
