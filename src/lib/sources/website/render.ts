import "server-only";
import { getBrowser } from "@/lib/browser/chromium";
import { safeFetch, TEXT_CONTENT_TYPES, type SafeFetchOptions } from "@/lib/security/safe-fetch";

/**
 * Optional JavaScript rendering for client-rendered sites (plan §3: "optional Playwright Chromium for JS-built sites").
 *
 * Safety model - the browser never touches the network itself:
 *  - every request is intercepted; only GET document/script/stylesheet/xhr/fetch requests are allowed, and each one is
 *    fetched by our own `safeFetch` (DNS-pinned, public addresses only, ports 80/443, redirects re-checked, size caps);
 *  - images, fonts, media, websockets and anything else are aborted; service workers and downloads are blocked;
 *  - the browser is launched with a dead proxy, so anything that slipped past interception fails;
 *  - a hard request cap and timeout per page. Nothing is clicked, typed or submitted (passive scan).
 */
const ALLOWED_TYPES = new Set(["document", "script", "stylesheet", "xhr", "fetch"]);
const SUBRESOURCE_TYPES = [...TEXT_CONTENT_TYPES, "application/javascript", "text/javascript", "application/x-javascript", "text/css", "application/manifest+json", ""];
const MAX_REQUESTS = 80;

export async function renderPage(url: URL, fetchOpts: SafeFetchOptions, timeoutMs = 20_000): Promise<string | null> {
  const browser = await getBrowser();
  if (!browser) return null;
  const context = await browser.newContext({ userAgent: fetchOpts.userAgent, serviceWorkers: "block", acceptDownloads: false, javaScriptEnabled: true });
  let requests = 0;
  try {
    await context.routeWebSocket(/.*/, (ws) => ws.close());
    await context.route("**/*", async (route) => {
      const req = route.request();
      let target: URL;
      try {
        target = new URL(req.url());
      } catch {
        return route.abort();
      }
      if (req.method() !== "GET" || !ALLOWED_TYPES.has(req.resourceType()) || !/^https?:$/.test(target.protocol) || ++requests > MAX_REQUESTS) {
        return route.abort();
      }
      try {
        const res = await safeFetch(target, { ...fetchOpts, maxRedirects: 3, maxBytes: 3_000_000, accept: SUBRESOURCE_TYPES });
        await route.fulfill({ status: res.status, contentType: res.contentType || "text/plain", body: res.body });
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const page = await context.newPage();
    await page.goto(url.toString(), { waitUntil: "load", timeout: timeoutMs });
    // Give client-side frameworks a moment to fetch data and render; stop early once the network is quiet.
    await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {});
    return await page.content();
  } catch (err) {
    console.warn("[render] failed for", url.toString(), (err as Error).message.split("\n")[0]);
    return null;
  } finally {
    await context.close().catch(() => {});
  }
}
