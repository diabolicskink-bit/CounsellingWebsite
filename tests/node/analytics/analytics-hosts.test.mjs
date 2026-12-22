import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";
import { isHostnameAllowed } from "../../../src/tracking/hostnameAllowlist.ts";

test("analytics accepts site and configured hosts without matching lookalikes", async context => {
  const vite = await createServer({
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true, watch: null },
  });
  context.after(() => vite.close());
  const { createAnalyticsHostAllowlist } = await vite.ssrLoadModule("/src/tracking/analyticsHosts.ts");
  const allowedHostnames = createAnalyticsHostAllowlist(
    " localhost, *.VERCEL.app, PREVIEW.example.com ",
  );

  for (const host of [
    "vivecounselling.com.au", "www.vivecounselling.com.au", "localhost",
    "branch-preview.vercel.app", "preview.example.com",
  ]) {
    assert.equal(isHostnameAllowed(allowedHostnames, host), true, host);
  }
  for (const host of ["vercel.app", "branch-preview.vercel.app.example.com"]) {
    assert.equal(isHostnameAllowed(allowedHostnames, host), false, host);
  }
});
