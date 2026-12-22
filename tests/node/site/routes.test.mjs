import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  feesRoutePath,
  getTrackedPagePath,
  isPrivateRoutePath,
  privateRoutePaths,
  publicRoutePaths,
} from "../../../src/app/routes.ts";

const metadata = JSON.parse(
  await readFile(new URL("../../../src/app/routeMetadata.json", import.meta.url), "utf8"),
);

test("only Fees links to Contact override the tracked page", () => {
  const fees = { trackedPagePath: feesRoutePath };
  assert.equal(getTrackedPagePath("/CONTACT/", fees), feesRoutePath);
  assert.equal(getTrackedPagePath("/contact", null), "/contact");
  assert.equal(getTrackedPagePath("/contact", { trackedPagePath: "/other" }), "/contact");
  assert.equal(getTrackedPagePath("/", fees), "/");
});

test("private routes remain separate from public metadata routes", () => {
  for (const privatePath of Object.values(privateRoutePaths)) {
    assert.equal(isPrivateRoutePath(privatePath), true);
    assert.ok(!Object.hasOwn(metadata.routes, privatePath));
  }
  const root = privateRoutePaths.overview;
  assert.equal(isPrivateRoutePath("/analytics/journey"), true);
  assert.equal(isPrivateRoutePath("/%64ashboard/client"), true);
  assert.equal(isPrivateRoutePath(root.toUpperCase() + "/new-report"), true);
  assert.equal(isPrivateRoutePath(root + "-other"), false);
  assert.equal(isPrivateRoutePath(publicRoutePaths.contact), false);
});
