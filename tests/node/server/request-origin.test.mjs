import assert from "node:assert/strict";
import { test } from "node:test";
import {
  enquiryOriginPolicy,
  getBlockedRequestLogDetails,
  getCrossSiteBlockReason,
  visitEventOriginPolicy,
  visitOriginPolicy,
} from "../../../src/server/http/request-origin.ts";

const host = "vivecounselling.com.au";
const origin = "https://vivecounselling.com.au";

function blockReason(headers, environment = {}) {
  return getCrossSiteBlockReason({ headers: { host, ...headers } }, environment, enquiryOriginPolicy);
}

test("Origin must contain a single HTTP(S) origin without a path, credentials or URL repairs", () => {
  for (const value of [
    host,
    origin + "/contact",
    origin + "?",
    origin + "#",
    "https://user:password@vivecounselling.com.au",
    "https:vivecounselling.com.au",
    "https:///vivecounselling.com.au",
    "https://\\vivecounselling.com.au",
    "https://vive\tcounselling.com.au",
    "null",
  ]) {
    assert.equal(blockReason({ origin: value }), "mismatched_origin", value);
  }
  assert.equal(blockReason({ Origin: origin, origin: ["https://attacker.example"] }), "mismatched_origin");
});

test("Referer fallback accepts page URLs but rejects malformed or foreign URLs", () => {
  assert.equal(blockReason({ referer: origin + "/contact?example=1" }), null);
  for (const referer of [
    "https://attacker.example/contact",
    "vivecounselling.com.au/contact",
    "blob:https://vivecounselling.com.au/id",
    "https://user:password@vivecounselling.com.au/contact",
    "https:///vivecounselling.com.au/contact",
    "https://vive\tcounselling.com.au/contact",
  ]) {
    assert.equal(blockReason({ referer }), "mismatched_referer", referer);
  }
});

test("cross-site signals take precedence over otherwise valid headers", () => {
  assert.equal(blockReason({ origin: "https://attacker.example", referer: origin + "/contact" }), "mismatched_origin");
  assert.equal(blockReason({ origin, "sec-fetch-site": "cross-site" }), "cross_site_fetch_site");
});

test("public writes allow missing origin signals, same-origin requests and configured hosts", () => {
  const environment = {
    SITE_URL: "https://www.vivecounselling.com.au/contact",
    VERCEL_URL: "deployment.example",
    VERCEL_BRANCH_URL: "branch.example",
  };
  assert.equal(blockReason({}), null);
  for (const allowed of [
    "HTTPS://VIVECOUNSELLING.COM.AU:443",
    "https://www.vivecounselling.com.au",
    "https://deployment.example",
    "https://branch.example",
  ]) {
    assert.equal(blockReason({ origin: allowed }, environment), null, allowed);
  }
});

test("local HTTP origins respect the endpoints' loopback allowances", () => {
  const local = host => ({ headers: { host, origin: "http://" + host } });
  for (const policy of [visitOriginPolicy, enquiryOriginPolicy, visitEventOriginPolicy]) {
    assert.equal(getCrossSiteBlockReason(local("localhost:4287"), {}, policy), null);
    assert.equal(getCrossSiteBlockReason(local("127.0.0.1:4287"), {}, policy), null);
  }
  const ipv6 = local("[::1]:4287");
  assert.equal(getCrossSiteBlockReason(ipv6, {}, visitOriginPolicy), null);
  assert.equal(getCrossSiteBlockReason(ipv6, {}, enquiryOriginPolicy), null);
  assert.equal(getCrossSiteBlockReason(ipv6, {}, visitEventOriginPolicy), "mismatched_origin");
});

test("omits URL paths, queries, and credentials from origin log fields", () => {
  const block = { reason: "mismatched_origin", status: 403 };
  const details = getBlockedRequestLogDetails({ headers: {
    origin: "https://attacker.example/private?secret=value#fragment",
    referer: "https://vivecounselling.com.au/private?secret=value#fragment",
  } }, block);
  assert.equal(details.origin, "https://attacker.example");
  assert.equal(details.refererOrigin, origin);
  assert.doesNotMatch(JSON.stringify(details), /private|secret|fragment/);

  const invalidDetails = getBlockedRequestLogDetails({ headers: {
    origin: "https://user:password@attacker.example",
    referer: "not a URL with private details",
  } }, block);
  assert.equal(invalidDetails.origin, "invalid");
  assert.equal(invalidDetails.refererOrigin, "invalid");
});
