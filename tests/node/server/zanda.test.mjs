import assert from "node:assert/strict";
import { test } from "node:test";
import { createZandaClient } from "../../../src/server/zanda/client.ts";

const apiKey = "synthetic-practice-key";
const mediaType = "application/vnd.zandaapi+json";
const emptyPage = { pageSize: 1, hasNextPage: false, items: [] };
const location = {
  data: { name: "Private location", serviceModality: "Phone", isActive: true, id: 123 },
};

function checkWith(fetch) {
  return createZandaClient({ apiKey, fetch }).checkConnection();
}

function pageResponse(page) {
  return Response.json(page, { headers: { "Content-Type": mediaType + "; charset=utf-8" } });
}

test("Zanda rejects missing or unsafe keys before requesting anything", async () => {
  let calls = 0;
  for (const key of [undefined, "", "  ", "key\r\nOther: injected", "key\u0000"]) {
    const client = createZandaClient({ apiKey: key, fetch: async () => { calls += 1; } });
    assert.deepEqual(await client.checkConnection(), { type: "failed", reason: "configuration" });
  }
  assert.equal(calls, 0);
});

test("Zanda makes one fixed Australian locations request and discards records and cursors", async () => {
  const requests = [];
  const result = await checkWith(async (url, init) => {
    requests.push({ url, init });
    return pageResponse({
      pageSize: "1",
      hasNextPage: true,
      nextCursor: "private-cursor",
      items: [location],
    });
  });

  assert.deepEqual(result, { type: "connected" });
  assert.equal(requests.length, 1);
  const [{ url, init }] = requests;
  assert.equal(url, "https://zandaapi.zandahealth.com/api/v1/locations?pageSize=1");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "manual");
  assert.equal(init.cache, "no-store");
  const headers = new Headers(init.headers);
  assert.equal(headers.get("X-API-Key"), apiKey);
  assert.equal(headers.get("Accept"), mediaType);
  assert.equal(headers.get("X-Time-Zone"), "Australia/Perth");
});

test("Zanda accepts an empty page but rejects incompatible successful responses", async () => {
  assert.deepEqual(await checkWith(async () => pageResponse(emptyPage)), { type: "connected" });

  const invalid = [
    Response.json(emptyPage),
    new Response("{", { headers: { "Content-Type": mediaType } }),
    pageResponse(null),
    pageResponse({ ...emptyPage, pageSize: 10 }),
    pageResponse({ ...emptyPage, hasNextPage: "false" }),
    pageResponse({ ...emptyPage, items: [location, location] }),
    pageResponse({ ...emptyPage, items: [location.data] }),
    pageResponse({ ...emptyPage, items: [{ data: { ...location.data, isActive: "yes" } }] }),
  ];
  for (const response of invalid) {
    assert.deepEqual(await checkWith(async () => response), { type: "failed", reason: "invalid_response" });
  }
});

test("Zanda classifies HTTP failures without reading the body, redirecting or retrying", async () => {
  for (const [status, reason] of [
    [302, "rejected"],
    [400, "rejected"],
    [401, "access"],
    [403, "access"],
    [429, "rate_limited"],
    [503, "unavailable"],
  ]) {
    let calls = 0;
    const response = new Response("private error details", {
      status,
      headers: { Location: "https://example.invalid/redirect" },
    });
    const result = await checkWith(async () => {
      calls += 1;
      return response;
    });
    assert.deepEqual(result, { type: "failed", reason });
    assert.equal(calls, 1);
    assert.equal(response.bodyUsed, false);
  }
});

test("Zanda reports only safe whole seconds from Retry-After", async () => {
  for (const delay of ["0", "25", "-1", "0.5", "1e3", "9007199254740992", "private text"]) {
    const result = await checkWith(async () => new Response(null, {
      status: 429,
      headers: { "Retry-After": delay },
    }));
    const expected = { type: "failed", reason: "rate_limited" };
    if (delay === "0" || delay === "25") expected.retryAfterSeconds = Number(delay);
    assert.deepEqual(result, expected);
  }
});

test("Zanda discards network exceptions containing sensitive details", async () => {
  const result = await checkWith(async () => {
    throw new Error(apiKey + " " + location.data.name);
  });
  assert.deepEqual(result, { type: "failed", reason: "unavailable" });
});

test("Zanda's five-second deadline still applies while waiting for the response body", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  const pending = checkWith(async (_url, init) => {
    signal = init.signal;
    const body = new ReadableStream({
      start(controller) {
        signal.addEventListener("abort", () => controller.error(signal.reason));
      },
    });
    return new Response(body, { headers: { "Content-Type": mediaType } });
  });
  await new Promise((resolve) => setImmediate(resolve));
  context.mock.timers.tick(4_999);
  assert.equal(signal.aborted, false);
  context.mock.timers.tick(1);
  assert.equal(signal.aborted, true);
  assert.deepEqual(await pending, { type: "failed", reason: "timeout" });
});
