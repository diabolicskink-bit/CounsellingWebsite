import assert from "node:assert/strict";
import { test } from "node:test";
import { createBotIpLookup } from "../../../src/server/visits/bot-network.ts";

const ip = "203.0.113.9";
const ipv6 = "2001:db8::9";

function lookupWith({ feeds = {}, resolver = {}, now, fetchRanges } = {}) {
  return createBotIpLookup({
    now,
    fetchRanges: fetchRanges ?? (async (url) => {
      const data = feeds[new URL(url).pathname.split("/").at(-1)];
      return { ok: data !== undefined, json: async () => data };
    }),
    createResolver: () => ({
      reverse: async () => [],
      resolve4: async () => [],
      resolve6: async () => [],
      cancel() {},
      ...resolver,
    }),
  });
}

test("a unique crawler range identifies IPv4, IPv6 and mapped addresses without DNS", async (context) => {
  const reverse = context.mock.fn(async () => []);
  const ranges = { prefixes: [{ ipv4Prefix: "203.0.113.0/24" }, { ipv6Prefix: "2001:db8::/48" }] };
  const lookup = lookupWith({ feeds: { "bingbot.json": ranges }, resolver: { reverse } });

  for (const address of [ip, ipv6, "::ffff:203.0.113.9"]) {
    assert.equal((await lookup(address))?.botName, "Bingbot", address);
  }
  assert.equal(reverse.mock.callCount(), 0);
  assert.equal(await lookup("203.0.114.9"), null);

  const ambiguous = lookupWith({ feeds: { "bingbot.json": ranges, "searchbot.json": ranges } });
  assert.equal(await ambiguous(ip), null);
});

test("DNS must confirm both a crawler hostname and the original IP", async () => {
  for (const [hostname, original, resolved, name] of [
    ["CRAWL.googlebot.com.", ip, ip, "Google crawler"],
    ["rate-limited-proxy-2001-db8-9.google.com", ipv6, "2001:db8:0:0:0:0:0:9", "Google crawler"],
    ["msnbot-203-0-113-9.search.msn.com", ip, ip, "Bingbot"],
    ["crawl.googlebot.com", ip, "192.0.2.10", null],
    ["crawl.googlebot.com.evil.test", ip, ip, null],
    ["evilsearch.msn.com", ip, ip, null],
    ["customer.googleusercontent.com", ip, ip, null],
  ]) {
    const lookup = lookupWith({ resolver: {
      reverse: async () => [hostname],
      resolve4: async () => original === ip ? [resolved] : [],
      resolve6: async () => original === ipv6 ? [resolved] : [],
    } });
    assert.equal((await lookup(original))?.botName ?? null, name, hostname);
  }
});

test("a malformed feed and DNS outage leave the identity unknown until a successful refresh", async () => {
  let time = 0;
  const feeds = { "bingbot.json": { prefixes: [{ ipv4Prefix: "0.0.0.0/0" }] } };
  const lookup = lookupWith({
    feeds, now: () => time,
    resolver: { reverse: async () => { throw new Error("DNS unavailable"); } },
  });
  assert.equal(await lookup(ip), null);

  feeds["bingbot.json"] = { prefixes: [{ ipv4Prefix: "203.0.113.0/24" }] };
  time += 5 * 60 * 1_000;
  assert.equal((await lookup(ip))?.botName, "Bingbot");
  feeds["bingbot.json"] = { prefixes: [{ ipv4Prefix: "192.0.2.0/24" }] };
  assert.equal((await lookup("203.0.113.10"))?.botName, "Bingbot");
  time += 48 * 60 * 60 * 1_000;
  assert.equal(await lookup(ip), null);
});

test("slow feed requests are aborted in time for DNS fallback", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const signals = [];
  const lookup = lookupWith({
    fetchRanges: async (_url, { signal }) => {
      signals.push(signal);
      return new Promise(() => {});
    },
    resolver: { reverse: async () => ["crawl.googlebot.com"], resolve4: async () => [ip] },
  });
  const result = lookup(ip);
  context.mock.timers.tick(900);
  assert.equal((await result)?.botName, "Google crawler");
  assert.ok(signals.length && signals.every((signal) => signal.aborted));
});

test("cancels stalled DNS work at the one-second deadline", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const cancel = context.mock.fn();
  const lookup = lookupWith({ resolver: {
    reverse: () => new Promise(() => {}),
    cancel,
  } });
  const result = lookup(ip);
  await new Promise((resolve) => setImmediate(resolve));
  context.mock.timers.tick(1_000);
  assert.equal(await result, null);
  assert.equal(cancel.mock.callCount(), 1);
});
