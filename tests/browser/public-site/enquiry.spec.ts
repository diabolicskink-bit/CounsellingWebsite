import { expect, test, type Locator } from "playwright/test";

async function fillEnquiry(form: Locator, path: "question" | "consult") {
  await form.locator('[name="name"]').fill("Alex Person");
  await form.locator('[name="email"]').fill("alex@example.com");
  await form.locator('[name="message"]').fill("Hello");
  await form.locator('[name="contactPath"]').selectOption(path);

  if (path === "consult") {
    await form.locator('[name="availability"]').fill("Weekday afternoons");
    await form.locator('[name="mobile"]').fill("0412 345 678");
    await form.locator('[name="timeZone"]').selectOption("AWST");
  }
}

test.describe("progressive enhancement", () => {
  test.use({ javaScriptEnabled: false });

  test("submits a consult through the native form without JavaScript", async ({ page }) => {
    await page.route("**/api/enquiry", route => route.fulfill({ contentType: "text/html", body: "Received" }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await fillEnquiry(form, "consult");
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
    await fillEnquiry(form, "question");
    const submit = form.locator('button[type="submit"]');
    try {
      await submit.click();
      await expect(submit).toBeDisabled();
      await expect(form.locator('[name="contactPath"]')).toBeDisabled();
      await expect(form.locator('[name="message"]')).toBeDisabled();
      await form.evaluate(element => (element as HTMLFormElement).requestSubmit());
    } finally {
      releaseRequest();
    }

    const success = page.getByRole("status");
    await expect(success).toBeVisible();
    await expect(success).toBeFocused();
    expect(requestCount).toBe(1);
  });

  test("switching from a consult to an appointment leaves the mobile number out of the request", async ({ page }) => {
    await page.route("**/api/enquiry", route => route.fulfill({ json: { ok: true } }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await fillEnquiry(form, "consult");
    await form.locator('[name="contactPath"]').selectOption("appointment");

    const submission = page.waitForRequest("**/api/enquiry");
    await form.locator('button[type="submit"]').click();
    const payload = (await submission).postDataJSON();
    expect(payload).toMatchObject({
      contactPath: "appointment", availability: "Weekday afternoons", timeZone: "AWST",
    });
    expect(payload).not.toHaveProperty("mobile");
  });

  test("keeps the message for retry if a 200 response does not confirm delivery", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/enquiry", route => route.fulfill({ contentType: "text/html", body: "Unexpected page" }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await fillEnquiry(form, "question");
    const submit = form.locator('button[type="submit"]');
    await submit.evaluate(button => button.scrollIntoView({ block: "end", behavior: "instant" }));
    await submit.click();
    await expect(form.getByRole("alert")).toBeInViewport({ ratio: 1 });
    await expect(form.locator('[name="message"]')).toHaveValue("Hello");
    await expect(submit).toBeEnabled();
  });

  test("shows a safe public error without technical details", async ({ page }) => {
    await page.route("**/api/enquiry", route => route.fulfill({
      json: { details: "Missing RESEND_API_KEY", error: "Provider configuration failed." },
      status: 502,
    }));
    await page.goto("/contact");

    const form = page.getByRole("form");
    await fillEnquiry(form, "question");
    await form.locator('button[type="submit"]').click();

    const alert = form.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText(/RESEND_API_KEY|Provider configuration/);
  });
});
