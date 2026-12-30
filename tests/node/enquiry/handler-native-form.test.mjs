import assert from "node:assert/strict";
import { test } from "node:test";
import { enquiryEmail } from "../../../src/shared/enquiry/contact.ts";
import { consultEnquiry, generalEnquiry, submitEnquiry } from "./handler-fixtures.mjs";

function submitForm(fields, options) {
  return submitEnquiry(new URLSearchParams(fields).toString(), {
    headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
    ...options,
  });
}

test("native forms deliver only the details relevant to the selected contact path", async () => {
  // Without JavaScript the browser submits every field, even after a change of choice.
  const form = { ...consultEnquiry, message: "Fees & availability?" };
  for (const contactPath of ["question", "appointment", "consult"]) {
    const { result, deliveries } = await submitForm({ ...form, contactPath });

    assert.equal(result.statusCode, 200, contactPath);
    assert.match(result.headers["content-type"], /^text\/html/);
    assert.equal(deliveries.length, 1);
    const email = deliveries[0].body;
    assert.ok(email.text.includes(form.message), contactPath);
    for (const format of ["text", "html"]) {
      const body = email[format];
      assert.equal(body.includes(form.availability), contactPath !== "question", `${contactPath} availability in ${format}`);
      assert.equal(body.includes(form.mobile), contactPath === "consult", `${contactPath} mobile in ${format}`);
    }
  }
});

test("native delivery failures offer direct email without exposing configuration", async () => {
  const { result } = await submitForm(generalEnquiry, { environment: {} });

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
