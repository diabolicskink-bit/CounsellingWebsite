import { expect, test } from "playwright/test";
import { captureAnalytics, requireAnalyticsScenario } from "./support";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test.describe("analytics availability", () => {
  requireAnalyticsScenario("blocked");

  test("configured analytics stays blocked on an unallowed host", async ({ page }) => {
    const { requests } = await captureAnalytics(page);
    await page.goto("/contact", { waitUntil: "networkidle" });
    expect(requests).toEqual([]);
  });
});

test.describe("first-party analytics", () => {
  requireAnalyticsScenario("enabled");

  test("section visibility is bounded to the current public page view", async ({ page }) => {
    const { visits, events } = await captureAnalytics(page);

    async function reveal(section: string, path: string) {
      const marker = page.locator(`[data-visit-section="${section}"]`);
      await marker.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect.poll(() => {
        const event = events.find(item => item.eventType === "section_visible" && item.properties.section === section);
        return visits.find(view => view.pageViewId === event?.pageViewId)?.path;
      }).toBe(path);
    }

    await page.goto("/");
    await reveal("home_intro", "/");
    await reveal("home_inclusive", "/");
    await page.getByRole("banner").getByRole("link", { name: "Fees", exact: true }).click();
    await reveal("contact_options", "/fees");
  });

  test("the consult invitation focuses the enquiry and credits the originating page once", async ({ page }) => {
    const { visits, events } = await captureAnalytics(page);
    await page.goto("/");
    await expect.poll(() => visits[0]?.path).toBe("/");

    await page.locator('[data-visit-section="consult_button"]').press("Enter");
    await expect(page).toHaveURL(/\/contact#contact-start$/);
    await expect(page.locator("#contact-start")).toBeFocused();

    // The visit queue sends clicks before the destination page view.
    await expect.poll(() => visits[1]?.path).toBe("/contact");
    const clicks = events.filter(event => event.eventType === "consult_cta_clicked");
    expect(clicks.map(event => event.pageViewId)).toEqual([visits[0].pageViewId]);
  });

  test("records landing attribution and the Fees virtual page", async ({ page }) => {
    const { visits } = await captureAnalytics(page);
    await page.goto(
      "/polyamory-enm-counselling?ad=enm&net=g&kw=polyamory%20therapy&mt=p&gclid=CjwK-test-click",
      {
        referer: "https://referrer.example/articles/open-relationships?source=directory",
      },
    );
    await expect.poll(() => visits.length).toBe(1);

    expect(visits[0]).toMatchObject({
      adCode: "enm",
      gclid: "CjwK-test-click",
      landingPath: "/polyamory-enm-counselling",
      matchType: "p",
      matchedKeyword: "polyamory therapy",
      networkCode: "g",
      path: "/polyamory-enm-counselling",
      referrerUrl: "https://referrer.example/articles/open-relationships?source=directory",
      visitId: expect.stringMatching(uuidV4),
      visitorId: expect.stringMatching(uuidV4),
    });

    await page.getByRole("banner").getByRole("link", { name: "Fees", exact: true }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect.poll(() => visits.length).toBe(2);
    expect(visits[1]).toMatchObject({
      landingPath: visits[0].landingPath,
      path: "/fees",
      visitId: visits[0].visitId,
      visitorId: visits[0].visitorId,
    });
  });

  test("passes the active visit context with an enquiry without exposing a client success event", async ({ page }) => {
    const { visits, events } = await captureAnalytics(page);
    await page.route("**/api/enquiry", route => route.fulfill({ json: { ok: true } }));

    await page.goto("/contact");
    await expect.poll(() => visits.length).toBe(1);
    const submission = page.waitForRequest("**/api/enquiry");
    const form = page.getByRole("form");
    await form.locator('[name="name"]').fill("Alex Person");
    await form.locator('[name="email"]').fill("alex@example.com");
    await form.locator('[name="message"]').fill("Hello");
    await form.locator('[name="contactPath"]').selectOption("question");
    await form.locator('button[type="submit"]').click();

    await expect(page.getByRole("status")).toBeVisible();
    expect((await submission).postDataJSON()).toMatchObject({
      analyticsPageViewId: visits[0].pageViewId,
      analyticsVisitId: visits[0].visitId,
    });
    expect(events.some((event) => event.eventType === "enquiry_sent")).toBe(false);
  });
});
