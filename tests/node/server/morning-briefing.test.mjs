import assert from "node:assert/strict";
import { test } from "node:test";
import { createMorningBriefingHandler } from "../../../api/morning-briefing.ts";
import { dayPlan } from "../../../src/server/briefing/dayPlan.ts";
import { trafficBreakdown } from "../../../src/server/briefing/traffic.ts";
import { createResponse } from "../support/http-response.mjs";
import { zandaPage, zandaResponse } from "../support/zanda-responses.mjs";

const environment = {
  VERCEL_ENV: "production", CRON_SECRET: "secret", ZANDA_API_KEY: "test-practice",
  RESEND_API_KEY: "test-mail", ENQUIRY_FROM_EMAIL: "from@example.test", ENQUIRY_TO_EMAIL: "other@example.test",
};
const request = { method: "GET", headers: { Authorization: "Bearer secret" } };
const resend = "https://api.resend.com/emails";
const keyword = "couples & counselling";
const visit = (trafficSource, referrerHost, details = {}) => ({
  visitorId: "a", visitNumber: 1, trafficSource, referrerHost, matchedKeyword: null, landingPath: "/",
  deviceType: "mobile", locationCountryCode: "AU", locationRegionCode: "WA",
  pageViews: [{ path: "/", activeSeconds: 10 }], events: [], ...details,
});
const stats = {
  visits: [
    visit("paid", "www.google.com", {
      matchedKeyword: keyword, landingPath: "/<contact>",
      pageViews: [{ path: "/<contact>", activeSeconds: 100 }, { path: "/contact", activeSeconds: 40 }],
      events: [{ eventType: "enquiry_sent", isEnquiryExcluded: false }],
    }),
    visit("repeat_paid", "www.google.com", {
      visitNumber: 2, matchedKeyword: keyword, landingPath: "/contact", locationRegionCode: "NSW",
      pageViews: [{ path: "/contact", activeSeconds: 60 }], events: [{ eventType: "phone_link_clicked", isEnquiryExcluded: false }],
    }),
    visit("referral", "example.org", {
      visitorId: "b", deviceType: "desktop", locationCountryCode: "NZ", locationRegionCode: null,
      pageViews: [{ path: "/", activeSeconds: 40 }], events: [{ eventType: "email_link_clicked", isEnquiryExcluded: true }],
    }),
  ],
  days: Array.from({ length: 29 }, (_, index) => ({
    date: `2026-12-${String(index + 3).padStart(2, "0")}`, visits: 2, paidVisits: 1, enquiries: 0,
  })),
  // Landing paths and keywords come from visitors' URLs.
  enquiries: [
    { eventType: "enquiry_failed", occurredAt: "2026-12-31T01:00:00Z", trafficSource: "referral",
      referrerHost: "example.org", landingPath: "/", matchedKeyword: null },
    { eventType: "enquiry_sent", occurredAt: "2026-12-31T02:10:00Z", trafficSource: "paid",
      referrerHost: "www.google.com", landingPath: "/<contact>", matchedKeyword: "couples & counselling" },
    { eventType: "phone_link_clicked", occurredAt: "2026-12-31T03:10:00Z", trafficSource: "repeat_paid",
      referrerHost: "www.google.com", landingPath: "/contact", matchedKeyword: null },
  ],
};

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

test("the approved inbox gets today's plan in Perth order, plus yesterday's enquiries and traffic", async t => {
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
        return zandaResponse({ data: {
          id: 42, preferredName: "Alex", lastName: "<Lee>", emailAddress: "private-contact", timeZone: "Australia/Sydney",
        } });
      }
      if (pathname.endsWith("/client-profiles/43")) return new Response(null, { status: 500 });
      assert.equal(searchParams.get("dateFrom"), "2027-01-01T00:00:00");
      assert.equal(searchParams.get("dateTo"), "2027-01-01T23:59:59");
      if (pathname.endsWith("/personal-appointments")) {
        return zandaPage([
          personal,
          { ...personal, isActive: false, title: "private-deleted" },
          { ...personal, start: "2026-12-31T15:59:00Z", title: "private-yesterday" },
        ]);
      }
      assert.equal(pathname, "/api/v1/appointments");
      return zandaPage([
        { ...client, id: 2, startAt: "14:00", endAt: "14:50", clients: [{ id: 43 }] },
        client,
        { ...client, startAt: "08:00", attendanceState: "Cancelled" },
        { ...client, startAt: "10:00", clientCapacity: "Personal Appointment", clients: null },
      ]);
    },
  }, { ...request, query: { to: "other@example.test" } });

  assert.deepEqual(dates, ["2026-12-31"]);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].headers["Idempotency-Key"], "morning-briefing/2027-01-01");
  const { to, subject, html, text } = JSON.parse(sent[0].body);
  assert.equal(to, "joel@vivecounselling.com.au");
  // Subjects and preview text show on lock screens, so they never carry names or titles.
  assert.equal(subject, "Fri 1 Jan · 2 sessions from 9:00 am · 2 enquiries yesterday · a form didn’t send");
  assert.doesNotMatch(html.match(/display:none[^>]*>([^<]*)/)[1], /Alex|Dentist/);
  assert.doesNotMatch(sent[0].body, /private-|other@example|8:00 am|10:00 am/);
  assert.match(text, new RegExp([
    "9:00 am – 9:50 am +Alex <Lee> · 50 min · 12:00 pm AEDT their time",
    "\\(2 hr 40 min free\\)", "12:30 pm +Dentist & lunch · Personal",
    "\\(1 hr 30 min free\\)", "2:00 pm – 2:50 pm +Name unavailable · 50 min",
  ].join(".*"), "s"));
  assert.match(html, /Alex &lt;Lee&gt;.*Dentist &amp; lunch/s);
  assert.match(text, /ENQUIRIES YESTERDAY · 2\nA form didn’t send at 9:00 am\./);
  assert.match(text, /10:10 am +Form · Google Ads · “couples & counselling” · landed on \/<contact>/);
  assert.match(html, /couples &amp; counselling.*\/&lt;contact&gt;/s);
  assert.doesNotMatch(html, /<contact>/);
  assert.match(text, /Visits 3 · Above usual \(2\)\n  Paid visits 1 · About usual \(1\)/);
  assert.match(text, /2 visitors · 1 returning · 1m 20s active per visit/);
  // An excluded email click leaves its visit uncounted as an enquiry.
  assert.match(text, /example\.org +1 +1\.0 +40s +0\n.*Google Ads +1 +2\.0 +2m 20s +1\n.*Google Ads \(return\) +1 +1\.0 +1m 0s +1/s);
  assert.match(text, /couples & counselling +2 +1\.5 +1m 40s +2/);
  assert.match(text, /\/<contact> +1 +1\n/);
  assert.match(text, /Western Australia +1\n.*New South Wales +1\n.*New Zealand +1/s);
  assert.match(text, /2 mobile \(67%\) · 1 desktop \(33%\)/);
  assert.match(html, /dashboard\/analytics\?date=2026-12-31/);
});

test("the traffic breakdown names familiar sources, folds minor referrers and counts each enquiring visit once", () => {
  const sites = ["a.example", "b.example", "c.example", "d.example"];
  const { sources, totals, pages, locations } = trafficBreakdown([
    visit("referral", "l.instagram.com", { events: [
      { eventType: "enquiry_sent", isEnquiryExcluded: false }, { eventType: "phone_link_clicked", isEnquiryExcluded: false },
    ] }),
    visit("referral", "www.instagram.com"),
    visit("referral", "www.google.com.au"),
    visit("referral", "www.google.com"),
    ...sites.map(host => visit("referral", host)),
    visit("direct", null, {
      locationCountryCode: "US", locationRegionCode: null, events: [{ eventType: "enquiry_sent", isEnquiryExcluded: true }],
    }),
  ]);
  assert.deepEqual(sources.map(row => [row.name, row.visits, row.enquired]), [
    ["Google search", 2, 0], ["Instagram", 2, 1], ["Other sites", 2, 0], ["a.example", 1, 0], ["b.example", 1, 0], ["Direct", 1, 0],
  ]);
  assert.deepEqual([totals.visits, totals.enquired, totals.paid], [9, 1, 0]);
  assert.deepEqual(pages, [{ path: "/", views: 9, landings: 9 }]);
  assert.deepEqual(locations, { wa: 8, states: [], countries: [["US", 1]], unknown: 0 });
});

test("the day plan shows gaps of half an hour or more, but not when a calendar is missing", () => {
  const at = time => Date.parse(`2027-01-01T${time}:00+08:00`);
  const session = (start, end) => ({ start: at(start), finish: at(end), clients: [{ name: "A", timeZone: null }] });
  const clients = [session("13:00", "13:50"), session("09:00", "09:50"), session("10:10", "11:00")];
  // Leave covering the whole day must not swallow the gaps between sessions.
  const leave = { start: at("00:00"), finish: Date.parse("2027-01-02T00:00:00+08:00"), title: "Leave" };
  const plan = dayPlan("2027-01-01", { clients, personal: [leave] });
  assert.deepEqual(plan.entries.map(entry => entry.kind === "free" ? entry.minutes : entry.kind),
    ["personal", "session", "session", 120, "session"]);
  assert.equal(plan.entries[0].allDay, true);
  assert.deepEqual([plan.sessions, plan.bookedMinutes, plan.firstStart, plan.lastFinish], [3, 150, at("09:00"), at("13:50")]);
  assert.ok(dayPlan("2027-01-01", { clients, personal: null }).entries.every(entry => entry.kind !== "free"));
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
      if (url.endsWith("client-profiles/42")) return zandaResponse({ data: { firstName: "Sam" } });
      if (url.includes("personal-appointments")) return new Response(null, { status: 503 });
      const date = new URL(url).searchParams.get("dateFrom").slice(0, 10);
      return zandaPage([
        { date, startAt: "12:00", endAt: "12:50", isActive: true, clients: [{ id: 42 }], attendanceState: "Pending" },
      ]);
    },
  });
  assert.match(email.text, /12:00 pm – 12:50 pm +Sam/);
  assert.match(email.text, /Personal appointments couldn’t be loaded from Zanda/);
  assert.match(email.text, /Website data couldn’t be loaded/);
  assert.doesNotMatch(email.text, /Nothing booked|private database|ENQUIRIES|0 visitors/);
});

test("a transient mail failure retries the same message and keeps provider errors private", async t => {
  const errors = [];
  t.mock.method(console, "error", (...args) => errors.push(args));
  const sends = [];
  const result = await invoke({ fetch: async (url, options) => {
    if (url !== resend) return zandaPage([]);
    sends.push([options.headers["Idempotency-Key"], options.body]);
    return new Response("private provider response", { status: sends.length === 1 ? 503 : 403 });
  } });
  assert.equal(sends.length, 2);
  assert.deepEqual(sends[0], sends[1]);
  assert.match(JSON.parse(sends[0][1]).text, /Nothing booked today/);
  assert.equal(result.statusCode, 502);
  assert.doesNotMatch(JSON.stringify([errors, result]), /private provider|test-mail/);
});
