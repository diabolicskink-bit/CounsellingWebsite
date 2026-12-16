import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import protectDashboard, { config, getDashboardAuthState } from "../../../middleware.ts";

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

function assertProtectedHeaders(response) {
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
}

test("authorizes a configured password containing colons", () => {
  assert.equal(
    getDashboardAuthState(
      basicAuthorization("report-owner", "correct:horse:battery"),
      { username: "report-owner", password: "correct:horse:battery" },
    ),
    "authorized",
  );
});

test("rejects missing, malformed, and incorrect authorization", () => {
  const credentials = { username: "report-owner", password: "secret" };

  assert.equal(getDashboardAuthState(null, credentials), "unauthorized");
  assert.equal(getDashboardAuthState("Bearer secret", credentials), "unauthorized");
  assert.equal(getDashboardAuthState("Basic not-the-token", credentials), "unauthorized");
  assert.equal(
    getDashboardAuthState(basicAuthorization("someone-else", "secret"), credentials),
    "unauthorized",
  );
  assert.equal(
    getDashboardAuthState(basicAuthorization("report-owner", "incorrect"), credentials),
    "unauthorized",
  );
});

test("fails closed when either dashboard credential is missing", () => {
  const authorization = basicAuthorization("report-owner", "secret");

  assert.equal(getDashboardAuthState(authorization, {}), "misconfigured");
  assert.equal(
    getDashboardAuthState(authorization, { username: "report-owner" }),
    "misconfigured",
  );
  assert.equal(
    getDashboardAuthState(authorization, { password: "secret" }),
    "misconfigured",
  );
});

test("middleware protects the dashboard and its API", () => {
  assert.deepEqual(config, {
    matcher: ["/dashboard/:path*", "/api/analytics/:path*"],
    runtime: "nodejs",
  });
});

test("middleware challenges unauthorized requests and passes authorized requests onward", () => {
  process.env.ANALYTICS_USERNAME = "report-owner";
  process.env.ANALYTICS_PASSWORD = "secret";

  const unauthorized = protectDashboard(new Request("https://example.test/dashboard"));
  const authorized = protectDashboard(new Request("https://example.test/dashboard", {
    headers: { authorization: basicAuthorization("report-owner", "secret") },
  }));

  assert.equal(unauthorized.status, 401);
  assert.equal(
    unauthorized.headers.get("www-authenticate"),
    'Basic realm="Vive dashboard", charset="UTF-8"',
  );
  assertProtectedHeaders(unauthorized);
  assert.equal(authorized.status, 200);
  assert.equal(authorized.headers.get("x-middleware-next"), "1");
  assertProtectedHeaders(authorized);
});

test("middleware returns an unavailable response when credentials are not configured", (context) => {
  delete process.env.ANALYTICS_USERNAME;
  delete process.env.ANALYTICS_PASSWORD;
  context.mock.method(console, "error", () => {});

  const response = protectDashboard(new Request("https://example.test/dashboard"));

  assert.equal(response.status, 503);
  assertProtectedHeaders(response);
  assert.equal(response.headers.get("www-authenticate"), null);
});
