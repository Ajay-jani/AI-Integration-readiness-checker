import { expect, test } from "@playwright/test";

/**
 * End-to-end smoke of the public tool (plan §1–§2) and the admin panel:
 * landing → scan (real crawl of a public site) → score during the wait → open report → details for PDF + demo → admin.
 * Target defaults to Encircle's own reference site (polite, we own it). Override with E2E_TARGET.
 * Admin login uses E2E_ADMIN_USERNAME / E2E_ADMIN_PASSWORD (the server's ADMIN_USERNAME / ADMIN_PASSWORD bootstrap).
 */
const TARGET = process.env.E2E_TARGET ?? "https://encircle-ai.vercel.app/index.html";
const SHOTS = process.env.E2E_SHOTS ?? "test-results/shots";

test("visitor scans a site, reads the ideas without signing up, then gets the PDF and a demo", async ({ page }) => {
  test.setTimeout(420_000); // a scan may take the full 5.5 minutes when the free AI services are busy
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("AI");
  await expect(page.getByRole("link", { name: "Start free scan" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/landing.png`, fullPage: true });

  // Plain validation and the SSRF guard both surface as friendly field errors.
  const url = page.getByLabel("Your website or web app address");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await expect(page.locator("#url-error")).toBeVisible();
  await url.fill("http://127.0.0.1/");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await expect(page.locator("#url-error")).toContainText(/private network/i);

  await expect(url).toBeFocused();
  await url.fill("someone@example.com");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await expect(page.locator("#url-error")).toContainText("looks like an email address");

  await url.fill(TARGET);
  await page.getByRole("combobox", { name: /Business type/ }).click();
  await page.getByRole("option", { name: "Agency / professional services" }).click();
  await page.getByRole("combobox", { name: /Main objective/ }).press("f"); // keyboard: opens and jumps to "Faster customer support"
  await page.keyboard.press("Enter");
  await expect(page.locator('input[name="objective"]')).toHaveValue("customer_support");
  await page.getByRole("button", { name: "Scan my website" }).first().click();
  await page.waitForURL(/\/scan\/[0-9a-f-]{36}$/);
  // The score shows while the ideas are still being prepared (or the whole report, when the scan was very quick)
  await expect(page.getByRole("img", { name: /AI readiness score: \d+ out of 100/ }).first()).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: `${SHOTS}/scanning.png`, fullPage: true });

  // The report is open: ideas first, no name or email needed
  await expect(page.getByRole("heading", { name: "AI ideas that fit your website" })).toBeVisible({ timeout: 335_000 });
  await expect(page.getByRole("heading", { name: "How we worked out your score" }).first()).toBeAttached();
  await expect(page.getByText("Technical detail")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5); // the report starts at its top, not in the middle
  await expect(page.getByRole("heading", { name: "What we found on your site" }).first()).toBeVisible();
  await expect(page.getByText("Checked by our software").first()).toBeVisible();
  // Score parts: strongest first, and the switch turns the list round
  const strongest = await page.locator(".part-row").first().innerText();
  await page.getByRole("button", { name: "Needs work first" }).click();
  await expect(page.locator(".part-row").last()).toContainText(strongest.split("\n")[0]);
  const cards = page.locator("article");
  expect(await cards.count()).toBeLessThanOrEqual(4);
  await page.screenshot({ path: `${SHOTS}/report.png`, fullPage: true });

  // The PDF needs details: without them the address leads back to the report
  const scanUrl = page.url().replace(/#.*$/, "");
  expect((await page.request.get(`${scanUrl}/pdf`, { maxRedirects: 0 })).status()).toBe(303);
  // The robot trap is gone for everybody: not visible, and not in what a screen reader gets
  await expect(page.locator('#keep input[name="leave_empty"]')).toBeHidden();
  expect(await page.locator("#keep").ariaSnapshot()).not.toMatch(/company website|leave_empty/i);
  await page.getByRole("button", { name: "Get my PDF and a free demo" }).click();
  await expect(page.getByText(/Please tick the box/)).toBeVisible();
  await page.getByLabel("Your name").fill("E2E Test");
  await page.getByLabel("Work email").fill("e2e@example.com");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Get my PDF and a free demo" }).click();
  await expect(page.getByRole("heading", { name: "Your PDF is ready" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "Download PDF" }).first()).toBeVisible();
  await expect(page.getByText(/Request sent/)).toBeVisible();

  // The audit PDF downloads after the details (built without a browser when BROWSER=off, as on Vercel free)
  const pdf = await page.request.get(page.url().replace(/#.*$/, "") + "/pdf");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Printable audit is available after the details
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
  await page.getByLabel("Username").fill("nobody");
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Username or password is incorrect.")).toBeVisible();

  const username = process.env.E2E_ADMIN_USERNAME;
  const password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(!username || !password, "Set E2E_ADMIN_USERNAME / E2E_ADMIN_PASSWORD to test a real sign-in");
  await page.getByLabel("Username").fill(username!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Scans", exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/admin.png`, fullPage: true });

  // A finished scan, if there is one ("3 ideas" is only shown for those)
  const site = page.locator("li[data-site]").filter({ hasText: /\d+ ideas?/ }).first();
  if (!(await site.count())) return;
  const mine = page.locator(`li[data-site="${await site.getAttribute("data-site")}"]`);

  // Trash and undo. Never "Delete forever" here: this test may run against a database with real leads.
  await mine.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByText(/moved to the trash/).first()).toBeVisible();
  await expect(mine).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(mine).toHaveCount(1);

  // The scan: five short tabs instead of one long page
  await mine.getByRole("link", { name: /^Open the scan/ }).click();
  await page.waitForURL(/\/admin\/scans\/[0-9a-f-]{36}$/);
  const scan = page.url();
  for (const tab of ["Brief", "Ideas", "Website", "Ask the client", "Proof"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(screens, `${tab} is too long`).toBeLessThan(5);
  }
  await page.goBack();
  await expect(page.getByRole("tab", { name: "Ask the client" })).toHaveAttribute("aria-selected", "true");

  // Sources open beside the text; Escape goes back to where you were
  await page.getByRole("tab", { name: "Website" }).click();
  await page.getByRole("tabpanel").getByRole("button", { name: /\d+ sources?$/ }).first().click();
  await expect(page.getByRole("dialog", { name: "Where this comes from" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Links saved before the report moved still work
  await page.goto(`${scan}/report#E1`);
  await expect(page.getByRole("dialog", { name: "Where this comes from" })).toBeVisible();
});
