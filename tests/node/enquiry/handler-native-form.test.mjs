import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryEmail } from "../../../src/shared/enquiry/contact.ts";
import { generalEnquiry, submitEnquiry } from "./handler-fixtures.mjs";

const headers = { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" };
const question = { ...generalEnquiry, enquiryType: "", contactPath: "question", message: "Fees & availability?" };

test("native forms use the selected contact path and deliver the relevant details", async () => {
  const appointment = { ...question, contactPath: "appointment", availability: "Tuesday afternoons", timeZone: "AWST" };
  const consult = { ...appointment, contactPath: "consult", mobile: "0412 345 678" };

  for (const [form, detail] of [
    [question, question.message],
    [appointment, appointment.availability],
    [consult, consult.mobile],
  ]) {
    const { result, deliveries } = await submitEnquiry(new URLSearchParams(form).toString(), { headers });

    assert.equal(result.statusCode, 200, form.contactPath);
    assert.match(result.headers["content-type"], /^text\/html/);
    assert.equal(deliveries.length, 1);
    assert.ok(deliveries[0].body.text.includes(detail), form.contactPath);
  }
});

test("native delivery failures offer direct email without exposing configuration", async () => {
  const { result } = await submitEnquiry(new URLSearchParams(question).toString(), { headers, environment: {} });

  assert.equal(result.statusCode, 500);
  assert.match(result.headers["content-type"], /^text\/html/);
  assert.ok(result.body.includes("mailto:" + enquiryEmail));
  assert.doesNotMatch(result.body, /RESEND_API_KEY|ENQUIRY_FROM_EMAIL/);
});

test("multipart submissions receive a safe HTML error before delivery", async () => {
  const { result, deliveries, warnings } = await submitEnquiry("secret body", {
    headers: { accept: "text/html", "content-type": "multipart/form-data; boundary=abc123" },
  });

  assert.equal(result.statusCode, 415);
  assert.match(result.headers["content-type"], /^text\/html/);
  assert.doesNotMatch(result.body, /multipart|unsupported_content_type|secret body/);
  assert.doesNotMatch(JSON.stringify(warnings), /secret body/);
  assert.equal(deliveries.length, 0);
});
