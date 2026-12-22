import assert from "node:assert/strict";
import { test } from "node:test";
import { getVisitClientIp, getVisitRequestEnvironment } from "../../../src/server/visits/request.ts";

test("uses device hints and stores only bounded single-line user agents", () => {
  for (const [headers, expected] of [
    [{ "sec-ch-ua-mobile": "?1" }, "mobile"],
    [{ "sec-ch-ua-mobile": "?0", "user-agent": "Mozilla/5.0 (Linux; Android 15; Tablet)" }, "tablet"],
    [{ "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }, "desktop"],
    [{}, "unknown"],
  ]) {
    assert.equal(getVisitRequestEnvironment({ headers }).deviceType, expected);
  }
  const stored = (value) => getVisitRequestEnvironment({ headers: { "user-agent": value } }).userAgent;
  assert.equal(stored("Googlebot/2.1\r\nInjected: value"), null);
  assert.equal(stored("x".repeat(1025)), "x".repeat(1024));
});

test("limits visit location to an Australian state or overseas country", () => {
  const australian = getVisitRequestEnvironment({ headers: {
    "x-vercel-ip-city": "Perth",
    "x-vercel-ip-country": "au",
    "x-vercel-ip-country-region": "wa",
    "x-vercel-ip-latitude": "-31.9523",
    "x-vercel-ip-longitude": "115.8613",
    "x-vercel-ip-postal-code": "6000",
  } });
  assert.equal(australian.locationCountryCode, "AU");
  assert.equal(australian.locationRegionCode, "WA");
  assert.doesNotMatch(JSON.stringify(australian), /Perth|31\.9523|115\.8613|6000/);

  for (const [country, region, expectedCountry] of [
    ["nz", "auk", "NZ"],
    ["AU", undefined, null],
    ["AU", "Western Australia", null],
    ["Australia", "WA", null],
  ]) {
    const location = getVisitRequestEnvironment({ headers: {
      "x-vercel-ip-country": country, "x-vercel-ip-country-region": region,
    } });
    assert.equal(location.locationCountryCode, expectedCountry);
    assert.equal(location.locationRegionCode, null);
  }
});

test("uses only a single Vercel-injected IP, never caller body or alternate headers", () => {
  const env = { VERCEL: "1" };
  const ip = "203.0.113.9";
  const ipv6 = "2001:db8::9";
  assert.equal(getVisitClientIp({ headers: { "X-Vercel-Forwarded-For": ip } }, env), ip);
  assert.equal(getVisitClientIp({ headers: { "x-vercel-forwarded-for": ipv6 } }, env), ipv6);
  assert.equal(getVisitClientIp({ headers: { "x-vercel-forwarded-for": ip } }, {}), null);
  assert.equal(getVisitClientIp({ body: { ip }, headers: { "x-forwarded-for": ip } }, env), null);
  for (const value of [ip + ", 192.0.2.1", [ip, "192.0.2.1"], ip + ":80", "unknown", "fe80::1%eth0"]) {
    assert.equal(getVisitClientIp({ headers: { "x-vercel-forwarded-for": value } }, env), null);
  }
});
