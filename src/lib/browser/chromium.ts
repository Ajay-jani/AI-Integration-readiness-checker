import "server-only";
import type { Browser } from "playwright-core";
import { env } from "@/lib/config/env";

/**
 * Optional headless Chromium (plan §3: Playwright for JS-built sites and for the audit PDF).
 * Available in the Docker image; on hosts without Chromium (e.g. Vercel Hobby) this returns null and callers
 * fall back (no JS rendering; printable HTML instead of a PDF attachment). One shared browser per server
 * process, closed after a minute of inactivity.
 */
const g = globalThis as unknown as { __browser?: Promise<Browser | null>; __browserIdle?: ReturnType<typeof setTimeout>; __browserMissing?: boolean };

export async function getBrowser(): Promise<Browser | null> {
  const e = env();
  if (e.BROWSER === "off" || g.__browserMissing) return null;
  if (!g.__browser) {
    g.__browser = (async () => {
      try {
        const { chromium } = await import("playwright-core");
        return await chromium.launch({
          headless: true,
          channel: e.BROWSER_CHANNEL || undefined,
          args: [
          "--disable-dev-shm-usage",
          // Defence in depth for JS rendering: all page traffic is intercepted and fetched via safeFetch, so the
          // browser itself needs no network. A dead proxy (also for loopback) makes anything that escapes fail.
          "--proxy-server=http://127.0.0.1:9",
          "--proxy-bypass-list=<-loopback>",
          "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
          "--disable-background-networking",
        ],
      });
      } catch (err) {
        g.__browserMissing = true; // don't retry on every request
        console.warn("[browser] Chromium unavailable, falling back:", (err as Error).message.split("\n")[0]);
        return null;
      }
    })();
  }
  const b = await g.__browser;
  if (!b || !b.isConnected()) {
    g.__browser = undefined;
    return b?.isConnected() ? b : null;
  }
  if (g.__browserIdle) clearTimeout(g.__browserIdle);
  g.__browserIdle = setTimeout(() => {
    const p = g.__browser;
    g.__browser = undefined;
    void p?.then((x) => x?.close()).catch(() => {});
  }, 60_000);
  g.__browserIdle.unref?.();
  return b;
}
