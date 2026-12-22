import assert from "node:assert/strict";
import { test } from "node:test";
import { createPageEngagementHandler } from "../../../api/page-engagement.ts";
import { createVisitHandler } from "../../../api/visit.ts";
import { createVisitEventHandler } from "../../../api/visit-event.ts";
import { VisitDatabaseConfigurationError } from "../../../src/server/visit-database.ts";
import { createVisitBotClassifier } from "../../../src/server/visits/bot.ts";
import { PageEngagementIdentityConflictError } from "../../../src/server/visits/engagement/repository.ts";
import {
  VisitEventIdentityConflictError,
  VisitEventPageViewConflictError,
  VisitEventVisitConflictError,
} from "../../../src/server/visits/events/repository.ts";
import {
  PageViewIdentityConflictError,
  VisitIdentityConflictError,
} from "../../../src/server/visits/repository.ts";
import { createResponse } from "../support/http-response.mjs";
import { captureLogs, engagement, event, visit } from "./fixtures.mjs";

const human = { isBot: false, botName: null, botCategory: null };
const visitHandler = (record) => createVisitHandler(record, async () => human);

async function invoke(handler, body, { method = "POST", headers = {} } = {}) {
  const { response, result } = createResponse();
  await handler({ method, body, headers: { "content-type": "application/json", ...headers } }, response);
  assert.equal(result.headers["cache-control"], "no-store");
  return result;
}

for (const { route, createHandler, body, limit, conflicts } of [
  {
    route: "visit", createHandler: visitHandler, body: visit, limit: 16 * 1024,
    conflicts: [VisitIdentityConflictError, PageViewIdentityConflictError],
  },
  {
    route: "visit-event", createHandler: createVisitEventHandler, body: event, limit: 4 * 1024,
    conflicts: [VisitEventVisitConflictError, VisitEventPageViewConflictError, VisitEventIdentityConflictError],
  },
  {
    route: "page-engagement", createHandler: createPageEngagementHandler, body: engagement, limit: 16 * 1024,
    conflicts: [PageEngagementIdentityConflictError],
  },
]) {
  test(`${route} accepts same-origin JSON up to its byte limit and returns no data`, async (context) => {
    captureLogs(context);
    const record = context.mock.fn();
    const result = await invoke(createHandler(record), JSON.stringify(body).padEnd(limit), {
      headers: {
        host: "vivecounselling.com.au",
        origin: "https://vivecounselling.com.au",
        "content-type": "Application/JSON; charset=UTF-8",
        "content-length": String(limit),
      },
    });
    assert.equal(record.mock.callCount(), 1);
    assert.equal(result.statusCode, 204);
    assert.equal(result.ended, true);
    assert.equal(result.body, undefined);
  });

  test(`${route} rejects cross-site, malformed and oversized writes before storage`, async (context) => {
    const logs = captureLogs(context);
    const record = context.mock.fn();
    const handler = createHandler(record);
    const oversized = { ...body, text: "\u00e9".repeat(limit / 2) };
    for (const [status, options, payload = body] of [
      [405, { method: "GET" }],
      [403, { headers: { referer: "https://attacker.example/private-path?secret=value" } }],
      [415, { headers: { "content-type": "text/plain" } }],
      [400, { headers: { "content-length": "1e2" } }],
      [413, { headers: { "content-length": String(limit + 1) } }],
      [413, { headers: { "content-length": "0" } }, JSON.stringify(oversized)],
      [413, {}, oversized],
      [400, {}, "{"],
    ]) {
      const result = await invoke(handler, payload, options);
      assert.equal(result.statusCode, status, JSON.stringify(options));
    }
    assert.equal(record.mock.callCount(), 0);
    assert.doesNotMatch(logs.join("\n"), /private-path|secret=value/);
  });

  test(`${route} keeps conflicts and storage failures private`, async (context) => {
    const logs = captureLogs(context);
    const privateData = /sensitive-test-value|polyamory therapy|CjwK-test-click|password|private-host/;
    for (const [status, error] of [
      ...conflicts.map((Conflict) => [409, new Conflict()]),
      [500, new VisitDatabaseConfigurationError()],
      [500, new Error("postgres://user:password@private-host/database")],
    ]) {
      const handler = createHandler(async () => { throw error; });
      const result = await invoke(handler, body);
      assert.equal(result.statusCode, status, error.name);
      assert.equal(typeof result.body.error, "string");
      const output = [JSON.stringify(result.body), ...logs].join("\n");
      assert.ok(!output.includes(error.message), error.name);
      assert.doesNotMatch(output, privateData);
    }
  });
}

test("visits retain paid attribution and normalise direct arrivals without ad data", async () => {
  const recorded = [];
  const handler = visitHandler(async (value) => recorded.push(value));
  const { visitorId, visitId, pageViewId } = visit;
  await invoke(handler, visit);
  await invoke(handler, { visitorId, visitId, pageViewId, landingPath: "/Contact", path: "/Contact" });

  const [paid, direct] = recorded;
  assert.partialDeepStrictEqual(paid, { ...visit, ...human, referrerHost: "www.google.com" });
  assert.partialDeepStrictEqual(direct, {
    landingPath: "/contact", path: "/contact", referrerUrl: null, referrerHost: null,
    adCode: null, gclid: null, isWebDriver: null,
  });
});

test("bot naming can use a trusted IP without storing it", async () => {
  const classify = createVisitBotClassifier({
    check: async () => ({ isBot: true, isVerifiedBot: false, bypassed: false }),
    identifyIp: async () => ({ botName: "OpenAI bot", botCategory: "AI bot" }),
    environment: { VERCEL: "1" },
  });
  const recorded = [];
  const handler = createVisitHandler(async (value) => recorded.push(value), classify);
  const result = await invoke(handler, { ...visit, isWebDriver: true }, {
    headers: { "x-vercel-forwarded-for": "203.0.113.9" },
  });
  assert.equal(result.statusCode, 204);
  assert.partialDeepStrictEqual(recorded[0], {
    isBot: true, botName: "OpenAI bot", botCategory: "AI bot", isWebDriver: true,
  });
  assert.doesNotMatch(JSON.stringify(recorded), /203\.0\.113\.9/);
});

test("a classifier failure leaves a visit unclassified and keeps provider details private", async (context) => {
  const logs = captureLogs(context);
  const recorded = [];
  const handler = createVisitHandler(
    async (value) => recorded.push(value),
    async () => { throw new Error("private bot provider detail"); },
  );
  assert.equal((await invoke(handler, visit)).statusCode, 204);
  assert.partialDeepStrictEqual(recorded[0], { isBot: null, botName: null, botCategory: null });
  assert.doesNotMatch(logs.join("\n"), /private bot provider detail/);
});

test("client events carry only controlled properties and optional page context", async (context) => {
  captureLogs(context);
  const recorded = [];
  const handler = createVisitEventHandler(async (value) => recorded.push(value));
  const started = { eventId: event.eventId, visitId: event.visitId, eventType: "enquiry_started", properties: {} };
  const phone = { ...event, eventType: "phone_link_clicked", properties: {} };
  const visible = { ...event, eventType: "section_visible", properties: { section: "home_intro" } };
  for (const body of [event, started, phone, visible]) {
    assert.equal((await invoke(handler, body)).statusCode, 204, body.eventType);
  }
  assert.deepEqual(recorded, [
    { ...event, source: "client" },
    { ...started, pageViewId: null, source: "client" },
    { ...phone, source: "client" },
    { ...visible, source: "client" },
  ]);
});

test("engagement records cumulative seconds against the supplied visitor, visit and page", async () => {
  const recorded = [];
  const handler = createPageEngagementHandler(async (value) => recorded.push(value));
  for (const activeSeconds of [1, 43_200]) {
    const body = { ...engagement, activeSeconds };
    assert.equal((await invoke(handler, body)).statusCode, 204);
    assert.deepEqual(recorded.at(-1), body);
  }
});

async function assertRejected(context, createHandler, valid, overrides) {
  const logs = captureLogs(context);
  const record = context.mock.fn();
  const handler = createHandler(record);
  for (const patch of overrides) {
    const result = await invoke(handler, { ...valid, ...patch });
    assert.equal(result.statusCode, 400, JSON.stringify(patch));
    assert.doesNotMatch(JSON.stringify(result.body), /secret|javascript|xxxxx/);
  }
  assert.equal(record.mock.callCount(), 0);
  assert.doesNotMatch(logs.join("\n"), /secret|javascript|xxxxx/);
}

test("visits exclude private routes, query strings and invalid attribution", (context) =>
  assertRejected(context, visitHandler, visit, [
    { visitorId: "invalid" },
    { path: "/contact?message=secret" },
    { path: "/DASHBOARD/client" },
    { landingPath: "/ANALYTICS/pages" },
    { referrerUrl: "javascript:alert(1)" },
    { matchedKeyword: "x".repeat(1025) },
    { isWebDriver: "true" },
  ]));

test("client events cannot forge server outcomes or store arbitrary values", (context) =>
  assertRejected(context, createVisitEventHandler, event, [
    { eventType: "enquiry_submit_attempted", properties: {} },
    { eventType: "enquiry_sent", properties: {} },
    { eventType: "enquiry_failed", properties: {} },
    { eventType: "unknown", properties: {} },
    { eventType: "phone_link_clicked", properties: { text: "secret" } },
    { properties: { option: "appointment", text: "secret" } },
    { properties: { option: "secret" } },
    { eventType: "section_visible", properties: { section: "secret" } },
    { eventType: "section_visible", properties: { section: "home_intro" }, pageViewId: null },
    { source: "server" },
    { eventId: "invalid" },
    { visitId: "invalid" },
    { pageViewId: "invalid" },
  ]));

test("engagement requires valid identity and bounded whole seconds", (context) =>
  assertRejected(context, createPageEngagementHandler, engagement, [
    { activeSeconds: 0 },
    { activeSeconds: 43_201 },
    { activeSeconds: 1.5 },
    { activeSeconds: "47" },
    { visitorId: "invalid" },
    { extra: "secret" },
  ]));
