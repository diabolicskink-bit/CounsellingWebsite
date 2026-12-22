import assert from "node:assert/strict";
import { test } from "node:test";
import { getSiteOrigin } from "../../../scripts/build/route-metadata-origin.mjs";

const site = { defaultOrigin: "https://example.com" };
const production = { VERCEL_ENV: "production", VERCEL_URL: "build.vercel.app" };

test("Preview uses the deployment hostname while production uses the configured domain", () => {
  assert.equal(getSiteOrigin(site, { ...production, VERCEL_ENV: "preview" }), "https://build.vercel.app");
  assert.equal(getSiteOrigin(site, production), site.defaultOrigin);
  assert.equal(getSiteOrigin(site, { ...production, SITE_URL: "www.example.com/contact" }), "https://www.example.com");
});

test("production rejects local canonical origins from either source", () => {
  assert.throws(() => getSiteOrigin(site, { ...production, SITE_URL: "http://localhost:4287" }), /loopback/);
  assert.throws(() => getSiteOrigin({ defaultOrigin: "http://127.0.0.1" }, production), /loopback/);
});
