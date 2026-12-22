import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import protectDashboard, { config } from "../../../middleware.ts";

const originalPassword = process.env.ANALYTICS_PASSWORD;
const originalUsername = process.env.ANALYTICS_USERNAME;

afterEach(() => {
  if (originalPassword === undefined) delete process.env.ANALYTICS_PASSWORD;
  else process.env.ANALYTICS_PASSWORD = originalPassword;

  if (originalUsername === undefined) delete process.env.ANALYTICS_USERNAME;
  else process.env.ANALYTICS_USERNAME = originalUsername;
});

function basicAuthorization(username, password) {
  return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
}

function requestDashboard(authorization) {
  const response = protectDashboard(new Request("https://example.test/dashboard", {
    headers: authorization ? { authorization } : {},
  }));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
  return response;
}

test("middleware protects the dashboard and its API", () => {
  assert.ok(config.matcher.includes("/dashboard/:path*"));
  assert.ok(config.matcher.includes("/api/analytics/:path*"));
});

test("middleware challenges missing or incorrect credentials and forwards an authenticated request", () => {
  process.env.ANALYTICS_USERNAME = "report-owner";
  process.env.ANALYTICS_PASSWORD = "secret:phrase";

  for (const authorization of [
    undefined,
    "Bearer secret",
    "Basic not-the-token",
    basicAuthorization("someone-else", "secret:phrase"),
    basicAuthorization("report-owner", "incorrect"),
  ]) {
    const response = requestDashboard(authorization);
    assert.equal(response.status, 401, authorization);
    assert.match(response.headers.get("www-authenticate"), /^Basic /);
  }

  const authorized = requestDashboard(basicAuthorization("report-owner", "secret:phrase"));
  assert.equal(authorized.status, 200);
  assert.equal(authorized.headers.get("x-middleware-next"), "1");
});

test("middleware fails closed when either dashboard credential is missing", context => {
  context.mock.method(console, "error", () => {});

  for (const missing of ["ANALYTICS_PASSWORD", "ANALYTICS_USERNAME"]) {
    process.env.ANALYTICS_USERNAME = "report-owner";
    process.env.ANALYTICS_PASSWORD = "secret";
    delete process.env[missing];
    const response = requestDashboard(basicAuthorization("report-owner", "secret"));
    assert.equal(response.status, 503, missing);
    assert.equal(response.headers.get("www-authenticate"), null);
  }
});
