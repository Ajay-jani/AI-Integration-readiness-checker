import robotsParser from "robots-parser";
import * as cheerio from "cheerio";
import { safeFetch, type SafeFetchOptions, type SafeFetchResult } from "@/lib/security/safe-fetch";
import { classifyPageType, extractPage, sameSite, type ExtractedPage } from "./extract";
import { matchSignals, type Signal } from "@/lib/detect/engine";

/**
 * Polite, bounded, priority-ordered crawler.
 *  - honours robots.txt (and Crawl-delay up to 2 s)
 *  - seeds from sitemap.xml + homepage links
 *  - prefers pages that explain the business (about, services, products, pricing, support, docs)
 *  - caps pages, bytes per page, total time; never follows off-site links
 */

export interface CrawlOptions {
  maxPages: number;
  concurrency: number;
  fetch: SafeFetchOptions;
  deadlineMs?: number; // total crawl budget (keeps us inside serverless limits)
  skipUrls?: Set<string>; // already stored (resume after retry)
  /** Injectable for tests; production always uses the SSRF-safe fetcher. */
  fetcher?: typeof safeFetch;
  /** Optional headless-browser renderer for client-rendered pages (returns rendered HTML or null). */
  renderer?: (url: URL) => Promise<string | null>;
  maxRendered?: number; // default 5
  _rendered?: { n: number }; // internal counter
}

export interface CrawledPage {
  url: string;
  isHome: boolean;
  pageType: string;
  response: Omit<SafeFetchResult, "body">;
  extracted: ExtractedPage | null;
  signals: Signal[];
  rendered?: boolean; // text/signals include content built by JavaScript (headless browser)
}

export interface CrawlReport {
  startUrl: string;
  finalHomeUrl: string | null;
  robots: { found: boolean; disallowedForUs: number; crawlDelay: number | null; sitemaps: string[] };
  sitemap: { found: boolean; urlCount: number };
  pages: CrawledPage[];
  skipped: { url: string; reason: string }[];
  errors: { url: string; error: string }[];
  /** Linked pages that returned an HTTP error (reported to the client; they do not use up the page budget). */
  broken: { url: string; status: number }[];
}

const ASSET_EXT = /\.(jpg|jpeg|png|gif|webp|avif|svg|ico|css|js|mjs|map|json|xml|pdf|zip|gz|rar|mp4|mp3|mov|avi|woff2?|ttf|eot|docx?|xlsx?|pptx?|csv)$/i;

const PRIORITY: [RegExp, number][] = [
  [/\/(about|company|who-we-are|our-story)/, 90],
  [/\/(services?|solutions?|what-we-do|capabilities|industries)/, 88],
  [/\/(products?|shop|store|collections?|catalog)/, 80],
  [/\/(pricing|plans)/, 85],
  [/\/(how-it-works|features|platform)/, 82],
  // Service pages often live at /some-service-name (no /services/ prefix): recognise them by their wording.
  [/(development|design|consulting|automation|maintenance|marketing|optimi[sz]ation|seo|repair|installation|cleaning|treatment|therapy|insurance|loans?|courses?|training|audit|integration|hosting|support)(\.html?)?$/, 84],
  [/\/(contact|get-in-touch|quote|enquir|inquir)/, 75],
  [/\/(support|help|faq|faqs|knowledge|kb)/, 78],
  [/\/(docs|documentation|developers?|api|integrations?)/, 76],
  [/\/(case-studies|customers|portfolio|work)/, 60],
  [/\/(book|booking|appointments?|reserve|schedule)/, 65],
  [/\/(careers|jobs)/, 35],
  [/\/(blog|news|insights|articles|resources)\/?$/, 45],
  [/\/(blog|news|insights|articles|resources)\/.+/, 25],
  [/\/(privacy|terms|cookie|legal)/, 5],
  [/\/(login|signin|account|register|cart|checkout|wp-admin|admin)/, 10],
];

export function scoreUrl(u: URL): number {
  const p = u.pathname.toLowerCase();
  let score = 40;
  for (const [re, s] of PRIORITY) {
    if (re.test(p)) {
      score = s;
      break;
    }
  }
  const depth = p.split("/").filter(Boolean).length;
  score -= Math.max(0, depth - 1) * 6;
  if (u.search) score -= 20;
  return score;
}

export function normaliseForCrawl(raw: string, home: URL): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!sameSite(u.hostname, home.hostname)) return null;
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (ASSET_EXT.test(u.pathname)) return null;
  u.hash = "";
  // Drop tracking parameters; keep others (they may change content) but they are deprioritised.
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|gclid|fbclid|mc_|ref$)/i.test(k)) u.searchParams.delete(k);
  if (u.pathname !== "/" && u.pathname.endsWith("/")) u.pathname = u.pathname.slice(0, -1);
  return u;
}

export async function crawlSite(start: URL, opts: CrawlOptions): Promise<CrawlReport> {
  const started = Date.now();
  const deadline = started + (opts.deadlineMs ?? 200_000);
  const report: CrawlReport = {
    startUrl: start.toString(),
    finalHomeUrl: null,
    robots: { found: false, disallowedForUs: 0, crawlDelay: null, sitemaps: [] },
    sitemap: { found: false, urlCount: 0 },
    pages: [],
    skipped: [],
    errors: [],
    broken: [],
  };

  // 1) Homepage first — it also tells us the canonical origin after redirects.
  const home = await fetchPage(start, true, opts).catch((e: Error) => {
    report.errors.push({ url: start.toString(), error: e.message });
    return null;
  });
  if (!home) return report;
  report.pages.push(home);
  report.finalHomeUrl = home.response.finalUrl;
  const origin = new URL(home.response.finalUrl);

  // 2) robots.txt
  const robotsUrl = new URL("/robots.txt", origin);
  let robots: ReturnType<typeof robotsParser> | null = null;
  try {
    const r = await (opts.fetcher ?? safeFetch)(robotsUrl, { ...opts.fetch, maxBytes: 500_000, accept: ["text/plain", "text/html", ""] });
    if (r.status === 200 && !/^\s*</.test(r.body)) {
      robots = robotsParser(robotsUrl.toString(), r.body);
      report.robots.found = true;
      report.robots.sitemaps = robots.getSitemaps().slice(0, 5);
      const delay = robots.getCrawlDelay(opts.fetch.userAgent);
      report.robots.crawlDelay = delay ?? null;
    }
  } catch {
    /* no robots.txt => allowed */
  }
  const allowed = (u: URL) => !robots || robots.isAllowed(u.toString(), opts.fetch.userAgent) !== false;
  const politeDelayMs = Math.min((report.robots.crawlDelay ?? 0) * 1000, 2000);

  // 3) Frontier: sitemap URLs + homepage links.
  const frontier = new Map<string, number>();
  const visited = new Set<string>([normaliseForCrawl(home.response.finalUrl, origin)?.toString() ?? home.response.finalUrl]);
  const add = (raw: string, bonus = 0) => {
    const u = normaliseForCrawl(raw, origin);
    if (!u) return;
    const key = u.toString();
    if (visited.has(key) || opts.skipUrls?.has(key)) return;
    frontier.set(key, Math.max(frontier.get(key) ?? -Infinity, scoreUrl(u) + bonus));
  };
  // Links in the main navigation are the pages the business itself considers most important.
  const navText = new Set((home.extracted?.navLabels ?? []).map((t) => t.toLowerCase()));
  home.extracted?.internalLinks.forEach((l) => add(l.url, navText.has(l.text.toLowerCase().trim()) ? 30 : 5));

  const sitemapUrls = await readSitemaps(report.robots.sitemaps.length ? report.robots.sitemaps : [new URL("/sitemap.xml", origin).toString()], opts);
  if (sitemapUrls.length) {
    report.sitemap = { found: true, urlCount: sitemapUrls.length };
    sitemapUrls.slice(0, 500).forEach((u) => add(u));
  }

  // 4) Crawl in priority order with bounded concurrency; cap blog posts / product pages.
  const typeCaps: Record<string, number> = { blog_post: 3, product_detail: 5, case_studies: 3, legal: 1, account: 1, careers: 1, other: 8 };
  const typeCounts: Record<string, number> = {};
  let attempts = 0;
  while (report.pages.length < opts.maxPages && frontier.size > 0 && Date.now() < deadline && attempts < opts.maxPages * 2) {
    const batch = [...frontier.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, Math.min(opts.concurrency, opts.maxPages - report.pages.length))
      .map(([u]) => u);
    batch.forEach((u) => {
      frontier.delete(u);
      visited.add(u);
    });
    attempts += batch.length;
    const results = await Promise.all(
      batch.map(async (u) => {
        const url = new URL(u);
        if (!allowed(url)) {
          report.robots.disallowedForUs++;
          report.skipped.push({ url: u, reason: "robots.txt disallow" });
          return null;
        }
        const guessType = classifyPageType(u, null, false);
        if ((typeCounts[guessType] ?? 0) >= (typeCaps[guessType] ?? Infinity)) {
          report.skipped.push({ url: u, reason: `page-type cap (${guessType})` });
          return null;
        }
        typeCounts[guessType] = (typeCounts[guessType] ?? 0) + 1;
        try {
          return await fetchPage(url, false, opts);
        } catch (e) {
          report.errors.push({ url: u, error: (e as Error).message });
          return null;
        }
      }),
    );
    for (const page of results) {
      if (!page) continue;
      const finalKey = normaliseForCrawl(page.response.finalUrl, origin)?.toString();
      if (finalKey && visited.has(finalKey) && finalKey !== normaliseForCrawl(page.url, origin)?.toString()) continue; // redirect dupe
      if (finalKey) visited.add(finalKey);
      if (page.response.status >= 400) {
        report.broken.push({ url: page.url, status: page.response.status });
        continue;
      }
      report.pages.push(page);
      page.extracted?.internalLinks.forEach((l) => add(l.url));
    }
    if (politeDelayMs) await new Promise((r) => setTimeout(r, politeDelayMs));
  }
  if (frontier.size && report.pages.length >= opts.maxPages) {
    report.skipped.push({ url: "(remaining frontier)", reason: `page limit ${opts.maxPages} reached; ${frontier.size} URLs not visited` });
  }
  return report;
}

async function fetchPage(url: URL, isHome: boolean, opts: CrawlOptions): Promise<CrawledPage> {
  const res = await (opts.fetcher ?? safeFetch)(url, opts.fetch);
  const isHtml = res.contentType === "text/html" || res.contentType === "application/xhtml+xml" || res.contentType === "";
  let extracted = isHtml && res.status < 400 ? extractPage(res.body, res.finalUrl) : null;
  const signals = matchSignals({
    url: res.finalUrl,
    headers: res.headers,
    cookieNames: res.setCookieNames,
    html: isHtml ? res.body : "",
    scriptSrcs: extracted?.scriptSrcs ?? [],
    urls: [...(extracted?.stylesheetHrefs ?? []), ...(extracted?.iframeSrcs ?? []), ...(extracted?.internalLinks.map((l) => l.url) ?? [])],
    meta: extracted?.meta ?? {},
  });
  // Client-rendered shell: optionally render with the headless browser and use the rendered DOM as well.
  let rendered = false;
  const counter = (opts._rendered ??= { n: 0 });
  if (extracted?.signals.clientRenderedShell && opts.renderer && counter.n < (opts.maxRendered ?? 5)) {
    counter.n++;
    const html = await opts.renderer(new URL(res.finalUrl)).catch(() => null);
    if (html) {
      const r = extractPage(html, res.finalUrl);
      if (r.mainText.length > extracted.mainText.length) {
        // The "client-rendered" flag describes the server HTML (what search and AI crawlers see), so keep it.
        extracted = { ...r, signals: { ...r.signals, clientRenderedShell: true } };
        rendered = true;
        const more = matchSignals({ url: res.finalUrl, headers: {}, cookieNames: [], html, scriptSrcs: r.scriptSrcs, urls: [...r.stylesheetHrefs, ...r.iframeSrcs, ...r.internalLinks.map((l) => l.url)], meta: r.meta });
        signals.push(...more.filter((s) => !signals.some((x) => x.patternKey === s.patternKey)));
      }
    }
  }
  // External link hosts (e.g. wa.me, calendly.com) are signals too.
  if (extracted) {
    const ext = matchSignals({ url: res.finalUrl, headers: {}, cookieNames: [], html: "", scriptSrcs: [], urls: extracted.externalHosts.map((h) => `https://${h}/`), meta: {} });
    signals.push(...ext.filter((s) => !signals.some((x) => x.patternKey === s.patternKey)));
  }
  // Drop the body (it can be large) once extraction and detection are done.
  const { body: _body, ...response } = res;
  void _body;
  return {
    url: url.toString(),
    isHome,
    pageType: classifyPageType(res.finalUrl, extracted?.title ?? null, isHome),
    response,
    extracted,
    signals,
    rendered,
  };
}

async function readSitemaps(urls: string[], opts: CrawlOptions): Promise<string[]> {
  const found: string[] = [];
  const queue = [...urls];
  let fetched = 0;
  while (queue.length && fetched < 4 && found.length < 2000) {
    const u = queue.shift()!;
    fetched++;
    try {
      const res = await (opts.fetcher ?? safeFetch)(new URL(u), { ...opts.fetch, maxBytes: 5_000_000, accept: ["application/xml", "text/xml", "text/plain", ""] });
      if (res.status !== 200) continue;
      const $ = cheerio.load(res.body, { xml: true });
      const childSitemaps = $("sitemapindex > sitemap > loc").map((_, el) => $(el).text().trim()).get();
      // Prefer page/product sitemaps over image/video ones.
      queue.push(...childSitemaps.filter((s) => !/image|video/i.test(s)).slice(0, 3));
      $("urlset > url > loc").each((_, el) => {
        if (found.length < 2000) found.push($(el).text().trim());
      });
    } catch {
      /* missing sitemap is normal */
    }
  }
  return found;
}
