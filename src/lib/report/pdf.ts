import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getBrowser } from "@/lib/browser/chromium";
import { renderAuditHtml } from "./audit-html";
import { renderAuditPdfLite } from "./pdf-lite";
import type { PublicReport } from "./public";

let logoCache: string | undefined;
export async function logoSvg(): Promise<string | undefined> {
  if (logoCache === undefined) {
    try {
      logoCache = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "public/brand/encircle-logo.svg"), "utf8");
    } catch {
      logoCache = "";
    }
  }
  return logoCache || undefined;
}

/**
 * Audit PDF (plan §2/§3). Uses headless Chromium when available (Docker, local Chrome) for a pixel-faithful copy of the
 * HTML audit; otherwise (e.g. Vercel Hobby) builds the PDF in pure JavaScript. Always returns a PDF.
 */
export async function renderAuditPdf(report: PublicReport, reportUrl?: string): Promise<Buffer> {
  try {
    const viaBrowser = await renderAuditPdfChromium(report, reportUrl);
    if (viaBrowser) return viaBrowser;
  } catch (err) {
    console.warn("[pdf] Chromium render failed, using the built-in PDF writer:", (err as Error).message.split("\n")[0]);
  }
  return renderAuditPdfLite(report, { reportUrl });
}

/**
 * The HTML audit printed by headless Chromium. The page is our own HTML; JavaScript is disabled and every network
 * request is blocked. Returns null when no browser is available on this host.
 */
async function renderAuditPdfChromium(report: PublicReport, reportUrl?: string): Promise<Buffer | null> {
  const browser = await getBrowser();
  if (!browser) return null;
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    await context.route("**/*", (route) => (route.request().url().startsWith("data:") ? route.continue() : route.abort()));
    const page = await context.newPage();
    await page.setContent(renderAuditHtml(report, { logoSvg: await logoSvg(), reportUrl }), { waitUntil: "load", timeout: 15_000 });
    return await page.pdf({ format: "A4", printBackground: true, margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" } });
  } finally {
    await context.close();
  }
}
