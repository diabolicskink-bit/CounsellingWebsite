import assert from "node:assert/strict";
import { test } from "node:test";
import { createVisitBotClassifier } from "../../../src/server/visits/bot.ts";
import { captureLogs } from "./fixtures.mjs";

const human = { isHuman: true, isBot: false, isVerifiedBot: false, bypassed: false };
const bot = { ...human, isHuman: false, isBot: true };
const request = (ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)") => ({
  headers: { "user-agent": ua, "x-vercel-forwarded-for": "203.0.113.9" },
});
const unnamed = (isBot) => ({ isBot, botName: null, botCategory: null });

function classifier(checkResult = human, overrides = {}) {
  return createVisitBotClassifier({
    check: async () => checkResult,
    environment: { VERCEL: "1" },
    identifyIp: async () => null,
    ...overrides,
  });
}

test("uses only verified BotID names and avoids IP lookups for known bots and ordinary visits", async (context) => {
  const identifyIp = context.mock.fn(async () => null);
  const verified = classifier({
    ...human, isVerifiedBot: true, verifiedBotName: " Verified bot ", verifiedBotCategory: " Search bot ",
  }, { identifyIp });
  const unflagged = classifier(human, { identifyIp });

  assert.deepEqual(await verified(request("Googlebot/2.1")), {
    isBot: true, botName: "Verified bot", botCategory: "Search bot",
  });
  assert.partialDeepStrictEqual(await unflagged(request("Googlebot/2.1")), { isBot: true, botName: "Googlebot" });
  assert.deepEqual(await unflagged(request()), unnamed(false));
  assert.equal(identifyIp.mock.callCount(), 0);
  assert.deepEqual(await classifier({ ...bot, verifiedBotName: "Unverified" })(request()), unnamed(true));
});

test("BotID failures preserve User-Agent identification without logging private data", async (context) => {
  const logs = captureLogs(context);
  const classify = classifier(human, {
    check: async () => { throw new Error("private request data"); },
  });
  assert.equal((await classify(request("GPTBot/1.4"))).botName, "GPTBot");
  assert.deepEqual(await classify(request()), unnamed(null));
  assert.doesNotMatch(logs.join("\n"), /private request data/);
});

test("disabled and bypassed BotID leave ordinary visits unclassified", async (context) => {
  const check = context.mock.fn(async () => human);
  const disabled = classifier(human, {
    environment: { VERCEL: "1", VITE_VISIT_BOT_DETECTION_ENABLED: "false" },
    check,
  });
  assert.deepEqual(await disabled(request()), unnamed(null));
  assert.equal((await disabled(request("Googlebot/2.1"))).isBot, true);
  assert.equal(check.mock.callCount(), 0);
  assert.deepEqual(await classifier({ ...human, bypassed: true })(request()), unnamed(null));
});

test("IP lookup can name a generic crawler and failure preserves a positive bot verdict", async () => {
  const identity = { botName: "OpenAI bot", botCategory: "AI bot" };
  const generic = classifier(human, { identifyIp: async () => identity });
  const verified = classifier({ ...human, isVerifiedBot: true }, {
    identifyIp: async () => { throw new Error("lookup failed"); },
  });
  assert.deepEqual(await generic(request("UnlistedCrawlerBot/1.0")), { ...identity, isBot: true });
  assert.deepEqual(await verified(request()), unnamed(true));
});

test("uses the Basic level for Vercel checks", async (context) => {
  const check = context.mock.fn(async () => human);
  await classifier(human, { check })(request());
  assert.equal(check.mock.calls[0].arguments[0].advancedOptions.checkLevel, "basic");
});
