import { expect, test } from "playwright/test";
import { captureAnalytics, requireAnalyticsScenario } from "./support";

requireAnalyticsScenario("enabled");

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/analytics(?:\/|\?|$)/, route =>
    route.fulfill({ status: 503, json: { error: "Reporting unavailable." } }));
});

test("a private page makes no collection or provider requests", async ({ page }) => {
  const { requests } = await captureAnalytics(page);
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  expect(requests).toEqual([]);
});

test("entering the dashboard discards the public document and its trackers", async ({ page }) => {
  const { visits } = await captureAnalytics(page);
  const hasTrackers = () => page.evaluate(() => "gtag" in window || "clarity" in window);
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await hasTrackers()).toBe(true);

  const loaded = page.waitForEvent("load");
  await page.evaluate(() => {
    history.pushState({}, "", "/dashboard/analytics");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await loaded;
  await expect(page).toHaveURL(/\/dashboard\/analytics$/);
  expect(await hasTrackers()).toBe(false);
  expect(visits.map(visit => visit.path)).toEqual(["/"]);
});
