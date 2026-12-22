import { expect, test, type Locator } from "playwright/test";

async function completeQuestionEnquiry(form: Locator) {
  await form.locator('[name="name"]').fill("Alex Person");
  await form.locator('[name="email"]').fill("alex@example.com");
  await form.locator('[name="message"]').fill("Hello");
  await form.locator('[name="contactPath"]').selectOption("question");
}

test.describe("progressive enhancement", () => {
  test.use({ javaScriptEnabled: false });

  test("submits a consult through the native form without JavaScript", async ({ page }) => {
    await page.route("**/api/enquiry", route => route.fulfill({ contentType: "text/html", body: "Received" }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await form.locator('[name="name"]').fill("Alex Person");
    await form.locator('[name="email"]').fill("alex@example.com");
    await form.locator('[name="message"]').fill("I would like an initial consult.");
    await form.locator('[name="contactPath"]').selectOption("consult");
    await form.locator('[name="availability"]').fill("Weekday afternoons");
    await form.locator('[name="mobile"]').fill("0412 345 678");
    await form.locator('[name="timeZone"]').selectOption("AWST");
    const submission = page.waitForRequest("**/api/enquiry");
    await form.locator('button[type="submit"]').press("Enter");

    const request = await submission;
    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toMatchObject({
      contactPath: "consult", email: "alex@example.com", availability: "Weekday afternoons",
      mobile: "0412 345 678", timeZone: "AWST",
    });
  });
});

test.describe("enquiry form", () => {
  test("prevents duplicate sends and focuses a successful response", async ({ page }) => {
    let requestCount = 0;
    let releaseRequest!: () => void;
    const pending = new Promise<void>(resolve => { releaseRequest = resolve; });
    await page.route("**/api/enquiry", async route => {
      requestCount++;
      await pending;
      await route.fulfill({ json: { ok: true } });
    });
    await page.goto("/contact");

    const form = page.getByRole("form");
    await completeQuestionEnquiry(form);
    const submit = form.locator('button[type="submit"]');
    await submit.click();
    await expect(submit).toBeDisabled();
    await form.evaluate(element => (element as HTMLFormElement).requestSubmit());
    releaseRequest();

    const success = page.getByRole("status");
    await expect(success).toBeVisible();
    await expect(success).toBeFocused();
    expect(requestCount).toBe(1);
  });

  test("shows a safe public error without technical details", async ({ page }) => {
    await page.route("**/api/enquiry", async (route) => route.fulfill({
      json: { details: "Missing RESEND_API_KEY", error: "Provider configuration failed." },
      status: 502,
    }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await completeQuestionEnquiry(form);
    await form.locator('button[type="submit"]').click();

    const alert = form.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText(/RESEND_API_KEY|Provider configuration/);
  });
});
