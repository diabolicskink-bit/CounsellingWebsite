import assert from "node:assert/strict";
import { test } from "node:test";
import { createMorningBriefingHandler } from "../../../api/morning-briefing.ts";
import { createResponse } from "../support/http-response.mjs";

const environment = {
  VERCEL_ENV: "production", CRON_SECRET: "secret", ZANDA_API_KEY: "test-practice",
  RESEND_API_KEY: "test-mail", ENQUIRY_FROM_EMAIL: "from@example.test", ENQUIRY_TO_EMAIL: "other@example.test",
};
const request = { method: "GET", headers: { Authorization: "Bearer secret" } };
const resend = "https://api.resend.com/emails";
const stats = {
  visitors: 2, visits: 3, returning: 1, direct: 0, paid: 1, repeatPaid: 1, referral: 1, internal: 0,
  activeSeconds: 240, pageViews: 4, forms: 1, emailClicks: 0, phoneClicks: 1, failures: 1,
};

function zanda(body) {
  return Response.json(body, { headers: { "Content-Type": "application/vnd.zandaapi+json" } });
}

function page(...records) {
  return zanda({ pageSize: 100, hasNextPage: false, items: records.map(data => ({ data })) });
}

async function invoke(dependencies, req = request) {
  const handler = createMorningBriefingHandler({ environment, readAnalytics: async () => stats, ...dependencies });
  const { response, result } = createResponse();
  await handler(req, response);
  return result;
}

test("only an authenticated Production cron can load records or send the briefing", async () => {
  const calls = [];
  const dependencies = { fetch: async url => calls.push(url), readAnalytics: async date => calls.push(date) };
  for (const [env, req, status] of [
    [{ VERCEL_ENV: "preview" }, request, 404],
    [{ CRON_SECRET: undefined }, request, 500],
    [{}, { method: "GET" }, 401],
    [{}, { method: "GET", headers: { authorization: "Bearer wrong!" } }, 401],
    [{}, { ...request, method: "POST" }, 405],
  ]) {
    const result = await invoke({ ...dependencies, environment: { ...environment, ...env } }, req);
    assert.equal(result.statusCode, status);
    assert.match(result.headers["cache-control"], /no-store/);
  }
  assert.deepEqual(calls, []);
});

test("the approved inbox gets only today's names and personal titles in Perth order, plus yesterday's aggregates", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T23:00:00Z") });
  const client = {
    id: 1, date: "2027-01-01", startAt: "09:00", endAt: "09:50", clients: [{ id: 42 }],
    attendanceState: "Pending", isActive: true, notes: "private-note", flag: "private-flag", location: { name: "private-place" },
  };
  const personal = { isActive: true, title: "Dentist & lunch", notes: "private-note", start: "2027-01-01T04:30:00Z" };
  const dates = [];
  const sent = [];
  const result = await invoke({
    readAnalytics: async date => { dates.push(date); return stats; },
    fetch: async (url, options) => {
      if (url === resend) {
        sent.push(options);
        return Response.json({ id: "accepted" });
      }
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith("/client-profiles/42")) {
        return zanda({ data: { id: 42, preferredName: "Alex", lastName: "<Lee>", emailAddress: "private-contact" } });
      }
      if (pathname.endsWith("/client-profiles/43")) return new Response(null, { status: 500 });
      assert.equal(searchParams.get("dateFrom"), "2027-01-01T00:00:00");
      assert.equal(searchParams.get("dateTo"), "2027-01-01T23:59:59");
      if (pathname.endsWith("/personal-appointments")) {
        return page(personal, { ...personal, isActive: false, title: "private-deleted" },
          { ...personal, start: "2026-12-31T15:59:00Z", title: "private-yesterday" });
      }
      assert.equal(pathname, "/api/v1/appointments");
      return page({ ...client, id: 2, startAt: "14:00", endAt: "14:50", clients: [{ id: 43 }] },
        client, { ...client, startAt: "08:00", attendanceState: "Cancelled" },
        { ...client, startAt: "10:00", clientCapacity: "Personal Appointment", clients: null });
    },
  }, { ...request, query: { to: "other@example.test" } });

  assert.deepEqual(dates, ["2026-12-31"]);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].headers["Idempotency-Key"], "morning-briefing/2027-01-01");
  const { to, subject, html, text } = JSON.parse(sent[0].body);
  assert.equal(to, "joel@vivecounselling.com.au");
  assert.doesNotMatch(subject, /Alex|Dentist/);
  assert.doesNotMatch(sent[0].body, /private-|other@example|8:00 am|10:00 am/);
  assert.match(text, /9:00 am +Alex <Lee>.*12:30 pm +Personal · Dentist & lunch.*2:00 pm +Name unavailable/s);
  assert.match(html, /Alex &lt;Lee&gt;.*Dentist &amp; lunch/s);
  assert.match(text, /Enquiries +2\n/);
  assert.match(text, /1m 20s/);
  assert.match(html, /dashboard\/analytics\?date=2026-12-31/);
});

test("a calendar or analytics outage is labelled and does not suppress the other appointments", async t => {
  t.mock.method(console, "warn", () => {});
  let email;
  await invoke({
    readAnalytics: async () => { throw new Error("private database details"); },
    fetch: async (url, options) => {
      if (url === resend) {
        email = JSON.parse(options.body);
        return Response.json({});
      }
      if (url.endsWith("client-profiles/42")) return zanda({ data: { firstName: "Sam" } });
      if (url.includes("personal-appointments")) return new Response(null, { status: 503 });
      const date = new URL(url).searchParams.get("dateFrom").slice(0, 10);
      return page({ date, startAt: "12:00", endAt: "12:50", isActive: true, clients: [{ id: 42 }], attendanceState: "Pending" });
    },
  });
  assert.match(email.text, /12:00 pm +Sam/);
  assert.match(email.text, /Personal appointments unavailable/);
  assert.match(email.text, /Analytics unavailable/);
  assert.doesNotMatch(email.text, /No appointments|private database|Visitors +0/);
});

test("a transient mail failure retries the same message and keeps provider errors private", async t => {
  const errors = [];
  t.mock.method(console, "error", (...args) => errors.push(args));
  const sends = [];
  const result = await invoke({ fetch: async (url, options) => {
    if (url !== resend) return page();
    sends.push([options.headers["Idempotency-Key"], options.body]);
    return new Response("private provider response", { status: sends.length === 1 ? 503 : 403 });
  } });
  assert.equal(sends.length, 2);
  assert.deepEqual(sends[0], sends[1]);
  assert.match(JSON.parse(sends[0][1]).text, /No appointments today/);
  assert.equal(result.statusCode, 502);
  assert.doesNotMatch(JSON.stringify([errors, result]), /private provider|test-mail/);
});
