import { test, type Page } from "playwright/test";

const analyticsQaScenario = process.env.ANALYTICS_QA_SCENARIO;

export function requireAnalyticsScenario(scenario: "blocked" | "enabled") {
  test.skip(
    analyticsQaScenario !== scenario,
    `This scenario is covered by the ${scenario} npm run qa:analytics build.`,
  );
}

function isProvider({ hostname }: URL) {
  return hostname === "www.googletagmanager.com"
    || hostname === "www.google-analytics.com"
    || hostname === "analytics.google.com"
    || hostname === "clarity.ms"
    || hostname.endsWith(".clarity.ms");
}

// Intercept even unexpected requests so a failed privacy check cannot reach a provider.
export async function captureAnalytics(page: Page) {
  const requests: string[] = [];
  const visits: { path: string; landingPath: string; visitId: string; visitorId: string; pageViewId: string }[] = [];
  const events: { eventType: string; pageViewId: string; properties: Record<string, string> }[] = [];

  await page.route(isProvider, async route => {
    requests.push(route.request().url());
    await route.fulfill({ body: "", contentType: "application/javascript" });
  });
  const endpoints = ["/api/visit", "/api/visit-event", "/api/page-engagement"];
  await page.route(url => endpoints.includes(url.pathname), async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(path);
    if (path === "/api/visit") visits.push(request.postDataJSON());
    if (path === "/api/visit-event") events.push(request.postDataJSON());
    await route.fulfill({ status: 204 });
  });

  return { requests, visits, events };
}
