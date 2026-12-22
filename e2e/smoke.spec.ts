import { expect, test } from "@playwright/test";

/**
 * End-to-end smoke of the public tool (plan §1–§2) and the admin panel:
 * landing → scan (real crawl of a public site) → lead step → report → walkthrough request → admin sees the lead.
 * Target defaults to Encircle's own reference site (polite, we own it). Override with E2E_TARGET.
 * Admin login uses E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (the server's ADMIN_EMAIL / ADMIN_PASSWORD bootstrap).
 */
const TARGET = process.env.E2E_TARGET ?? "https://encircle-ai.vercel.app/index.html";
const SHOTS = process.env.E2E_SHOTS ?? "test-results/shots";

test("visitor scans a site, unlocks the report and requests a walkthrough", async ({ page }) => {
  test.setTimeout(260_000);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("AI");
  await expect(page.getByRole("link", { name: "How it works" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/landing.png`, fullPage: true });

  // Plain validation and the SSRF guard both surface as friendly field errors.
  const url = page.getByLabel("Your website or web app address");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await expect(page.locator("#url-error")).toBeVisible();
  await url.fill("http://127.0.0.1/");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await expect(page.locator("#url-error")).toContainText(/not allowed|private|reserved/i);

  await url.fill(TARGET);
  await page.getByLabel(/Business type/).selectOption("Agency / professional services");
  await page.getByLabel(/Main objective/).selectOption("customer_support");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await page.waitForURL(/\/scan\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Your details")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/scanning.png`, fullPage: true });

  // Step 2: score preview + lead form
  await expect(page.getByRole("heading", { name: /Where should we send your report\?|Unlock your full report/ })).toBeVisible({ timeout: 220_000 });
  await expect(page.getByRole("img", { name: /AI readiness score: \d+ out of 100/ })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/lead-step.png`, fullPage: true });
  await page.getByRole("button", { name: "Show my report" }).click();
  await expect(page.getByText(/Please tick the box/)).toBeVisible();
  await page.getByLabel("Your name").fill("E2E Test");
  await page.getByLabel("Work email").fill("e2e@example.com");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Show my report" }).click();

  // Step 3: the report
  await expect(page.getByRole("heading", { name: "How we worked out your score" }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "What we found on your site" }).first()).toBeVisible();
  await expect(page.getByText("Checked by our software").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
  // Score parts: strongest first, and the switch turns the list round
  const strongest = await page.locator(".part-row").first().innerText();
  await page.getByRole("button", { name: "Needs work first" }).click();
  await expect(page.locator(".part-row").last()).toContainText(strongest.split("\n")[0]);
  const cards = page.locator("article");
  expect(await cards.count()).toBeLessThanOrEqual(4);
  await page.screenshot({ path: `${SHOTS}/report.png`, fullPage: true });

  await page.getByRole("button", { name: "Request a Live Prototype / Integration Walkthrough" }).click();
  await expect(page.getByText(/Request sent/)).toBeVisible();

  // The audit PDF downloads after the lead step (built without a browser when BROWSER=off, as on Vercel free)
  const pdf = await page.request.get(page.url().replace(/#.*$/, "") + "/pdf");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Printable audit is available after the lead step
  const audit = await page.request.get(page.url().replace(/#.*$/, "") + "/audit");
  expect(audit.status()).toBe(200);
  expect(await audit.text()).toContain("AI Integration Readiness Audit");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.screenshot({ path: `${SHOTS}/report-mobile.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("admin panel requires sign-in and lists leads", async ({ page }) => {
  await page.goto("/admin");
  await page.waitForURL(/\/admin\/login/);
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();

  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(!email || !password, "Set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD to test a real sign-in");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Leads & scans" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/admin.png`, fullPage: true });

  // Full report: a "sources" link opens the right card even when it is far down the long list
  const open = page.locator("details li").filter({ hasText: "Completed" }).locator("a", { hasText: "Team view" }).first(); // a finished scan, if there is one
  if (await open.count()) {
    await page.goto(`${await open.getAttribute("href")}/report`);
    const nav = page.getByRole("navigation", { name: "Report contents" });
    await expect(nav.getByText("You are reading")).toBeVisible();
    const last = page.locator('li[id^="E"]').last();
    const ref = await last.getAttribute("id");
    await page.goto(`${page.url()}#${ref}`);
    await page.reload();
    await expect(last).toBeInViewport();
    await expect(nav.locator('[aria-current="location"]')).toHaveText("Where every fact came from");
  }
});
