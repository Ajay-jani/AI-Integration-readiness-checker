import robotsParser from "robots-parser";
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
  /** urlCount is a minimum when complete is false. */
  sitemap: { found: boolean; urlCount: number; complete: boolean };
  pages: CrawledPage[];
  skipped: { url: string; reason: string }[];
  errors: { url: string; error: string }[];
  /** The site refused our scanner (firewall, bot protection or rate limit). We stop and say so; we never try to get around it. */
  blocked: { status: number } | null;
  /** Linked pages that returned an HTTP error (reported to the client; they do not use up the page budget). */
  broken: { url: string; status: number }[];
}

const ASSET_EXT = /\.(jpg|jpeg|png|gif|webp|avif|svg|ico|css|js|mjs|map|json|xml|pdf|zip|gz|rar|mp4|mp3|mov|avi|woff2?|ttf|eot|docx?|xlsx?|pptx?|csv)$/i;

const PRIORITY: [RegExp, number][] = [
  [/\/(about|who-we-are|our-story|company(\/|$))/, 90],
  [/\/(services?|solutions?|what-we-do|capabilities|industries)/, 88],
  [/\/(products?|shop|store|collections?|catalog)/, 80],
  [/\/(pricing|plans)/, 85],
  [/\/(how-it-works|features|platform)/, 82],
  // Service pages often live at /some-service-name (no /services/ prefix): recognise them by their wording.
  [/(development|design|consulting|automation|maintenance|marketing|optimi[sz]ation|seo|repair|installation|cleaning|treatment|therapy|insurance|loans?|courses?|training|audit|integration|hosting|support)(\.html?)?$/, 84],
  [/\/(contact|get-in-touch|quote|enquir|inquir)/, 75],
  [/\/(support|help|faqs?|frequently-asked|knowledge|kb)/, 78],
  [/\/(docs|documentation|developers?|api|integrations?)/, 76],
  [/\/(case-studies|customers|portfolio|work)/, 60],
  [/\/(book|booking|appointments?|reserve|schedule)/, 65],
  [/\/(careers|jobs)/, 35],
  [/\/(blog|news|insights|articles|resources)\/?$/, 45],
  [/\/(blog|news|insights|articles|resources)\/.+/, 25],
  [/\/(privacy|terms|cookie|legal)/, 5],
  [/\/(login|signin|account|register|cart|checkout|wp-admin|admin)/, 10],
];

const BASE_PAGES = 25;
const EXTRA_PAGES_MS = 75_000;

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
  if (/[?&]page=\d|\/page\/\d+$/.test(u.pathname + u.search)) score -= 30; // page 2, 3... of a list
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
    sitemap: { found: false, urlCount: 0, complete: false },
    pages: [],
    skipped: [],
    errors: [],
    broken: [],
    blocked: null,
  };

  // 1) Homepage first - it also tells us the canonical origin after redirects.
  const home = await fetchPage(start, true, opts).catch((e: Error) => {
    report.errors.push({ url: start.toString(), error: e.message });
    return null;
  });
  if (!home) return report;
  if (refused(home)) {
    report.blocked = { status: home.response.status };
    return report;
  }
  if (home.response.status >= 400) {
    report.broken.push({ url: home.url, status: home.response.status });
    return report;
  }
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
      report.robots.sitemaps = robots.getSitemaps().slice(0, 20);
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
  home.extracted?.internalLinks.forEach((l) => add(l.url, navText.has(l.text.toLowerCase().trim()) ? 20 : 5));

  // Without a sitemap in robots.txt, try the two usual addresses.
  const usual = [new URL("/sitemap.xml", origin).toString()];
  let map = await readSitemaps(report.robots.sitemaps.length ? report.robots.sitemaps : usual, origin, opts);
  if (!map.urls.length) map = await readSitemaps(report.robots.sitemaps.length ? usual : [new URL("/sitemap_index.xml", origin).toString()], origin, opts);
  if (map.urls.length) {
    report.sitemap = { found: true, urlCount: map.urls.length, complete: map.complete };
    sampleByTemplate(map.urls).forEach((u) => add(u));
  }

  // 4) Read the most useful pages, a few of every kind (see PagePicker).
  const picker = new PagePicker(origin);
  let attempts = 0;
  let refusedInARow = 0;
  let slowDownMs = 0;
  while (report.pages.length < opts.maxPages && frontier.size > 0 && Date.now() < deadline && attempts < opts.maxPages * 2) {
    // Pages beyond the first 25 are a bonus for sites that answer quickly; the AI ideas need the rest of the time.
    if (report.pages.length >= BASE_PAGES && Date.now() - started > EXTRA_PAGES_MS) break;
    const batch = picker.take(frontier, Math.min(opts.concurrency, opts.maxPages - report.pages.length));
    if (!batch.length) break; // only kinds we have read enough of are left
    batch.forEach((u) => visited.add(u));
    attempts += batch.length;
    const results = await Promise.all(
      batch.map(async (u) => {
        const url = new URL(u);
        if (!allowed(url)) {
          report.robots.disallowedForUs++;
          report.skipped.push({ url: u, reason: "robots.txt disallow" });
          return null;
        }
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
      if (refused(page)) {
        // Not a broken link: the page exists, the site just does not want it read by a tool.
        report.skipped.push({ url: page.url, reason: `refused by the site (HTTP ${page.response.status})` });
        refusedInARow++;
        if (page.response.status === 429) slowDownMs = 1500; // "too many requests": read more slowly from now on
        continue;
      }
      refusedInARow = 0;
      if (page.response.status >= 400) {
        report.broken.push({ url: page.url, status: page.response.status });
        continue;
      }
      report.pages.push(page);
      page.extracted?.internalLinks.forEach((l) => add(l.url));
    }
    if (refusedInARow >= 6) {
      report.blocked = { status: 403 };
      break; // the site has started to refuse us: stop asking
    }
    const pause = Math.max(politeDelayMs, slowDownMs);
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  if (frontier.size) {
    report.skipped.push({ url: "(remaining frontier)", reason: `${report.pages.length} of up to ${opts.maxPages} pages read; ${frontier.size} known URLs not visited` });
  }
  return report;
}

/** 401/403/429, or Cloudflare's check page: the site refuses automated visits. */
function refused(p: CrawledPage): boolean {
  return [401, 403, 429].includes(p.response.status) || p.response.headers["cf-mitigated"] === "challenge";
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

const SITEMAP_FILES = 30;
const SITEMAP_URLS = 20_000;
const SITEMAP_MS = 20_000;

/**
 * Reads the site's page list, including split sitemaps (big sites have one file per 1,000-50,000 pages).
 * `complete` is false when a file could not be read or a limit was hit: the count is then a minimum, never a total.
 */
async function readSitemaps(starts: string[], home: URL, opts: CrawlOptions): Promise<{ urls: string[]; complete: boolean }> {
  const urls = new Set<string>();
  const seen = new Set(starts);
  let queue = [...starts];
  let fetched = 0;
  let complete = true;
  const until = Date.now() + SITEMAP_MS;
  while (queue.length) {
    if (fetched >= SITEMAP_FILES || urls.size >= SITEMAP_URLS || Date.now() > until) {
      complete = false;
      break;
    }
    const batch = queue.slice(0, Math.min(opts.concurrency, SITEMAP_FILES - fetched));
    queue = queue.slice(batch.length);
    fetched += batch.length;
    const bodies = await Promise.all(
      batch.map(async (u) => {
        try {
          const res = await (opts.fetcher ?? safeFetch)(new URL(u), { ...opts.fetch, maxBytes: 10_000_000, accept: ["application/xml", "text/xml", "text/plain", ""] });
          if (res.status !== 200) return null;
          if (res.truncated) complete = false;
          return res.body;
        } catch {
          return null; // a missing sitemap is normal; an unreadable part makes the count a minimum
        }
      }),
    );
    for (const body of bodies) {
      if (body === null) {
        complete = false;
        continue;
      }
      // Plain text matching instead of an XML parser: these files can hold 50,000 entries. <image:loc> does not match.
      const locs = [...body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
      if (/<sitemapindex[\s>]/i.test(body)) {
        for (const l of locs) if (!/image|video/i.test(l) && !seen.has(l)) {
          queue.push(l);
          seen.add(l);
        }
      } else {
        for (const l of locs) {
          const u = normaliseForCrawl(l, home);
          if (!u) continue;
          if (urls.size >= SITEMAP_URLS) {
            complete = false;
            break;
          }
          urls.add(u.toString());
        }
      }
    }
  }
  return { urls: [...urls], complete };
}

/** Kind of page for choosing what to read: the page type, plus branch/area pages, which can run into the thousands. */
export function crawlKind(u: URL): string {
  const type = classifyPageType(u.toString(), null, false);
  if (type === "other" && /\/(locations?|branches|branch|find-a-store|store-locator|service-areas?|areas-(we-)?serve[d]?|offices|cities)(\/|$|-)/i.test(u.pathname)) return "location";
  return type;
}

/** Pages built from the same template: same kind, same first folder, same depth. */
function templateOf(u: URL, kind: string): string {
  const parts = u.pathname.toLowerCase().split("/").filter(Boolean);
  return `${kind}:${parts.length > 1 ? parts[0] : ""}:${parts.length}`;
}

/** At most `perGroup` addresses per template, spread evenly, so 3,000 product pages cannot hide the one help page. */
export function sampleByTemplate(urls: string[], perGroup = 40, max = 3000): string[] {
  const groups = new Map<string, string[]>();
  for (const raw of urls) {
    const u = new URL(raw);
    const key = templateOf(u, crawlKind(u));
    const g = groups.get(key);
    if (g) g.push(raw);
    else groups.set(key, [raw]);
  }
  const picked = [...groups.values()].map((g) => (g.length <= perGroup ? g : Array.from({ length: perGroup }, (_, i) => g[Math.floor((i * g.length) / perGroup)])));
  // Small groups first: a page that exists once says more than one of thousands.
  return picked.sort((a, b) => a.length - b.length).flat().slice(0, max);
}

/** Kinds worth seeing at least once before reading more of the same. */
const KEY_KINDS = new Set(["about", "services", "products", "product_detail", "pricing", "support", "docs", "contact", "booking", "case_studies", "blog_index", "location"]);
const KIND_CAPS: Record<string, number> = { about: 5, contact: 3, pricing: 4, booking: 4, support: 6, blog_index: 3, blog_post: 4, product_detail: 8, case_studies: 4, location: 4, legal: 1, account: 1, careers: 1, other: 14 };
const LANGUAGE_FOLDER = /^\/(ar|cs|da|de|en|es|fi|fr|he|hi|it|ja|ko|nl|no|pl|pt|ro|ru|sv|th|tr|uk|vi|zh)(-[a-z]{2,4})?(\/|$)/i;

/** Chooses the next pages: the best address, minus a growing penalty for pages like the ones already chosen. */
class PagePicker {
  private readonly kinds = new Map<string, number>();
  private readonly templates = new Map<string, number>();
  private readonly slugs = new Set<string>();
  private readonly info = new Map<string, { kind: string; template: string; slug: string; otherLanguage: boolean }>();
  constructor(private readonly home: URL) {}

  private describe(key: string) {
    let d = this.info.get(key);
    if (!d) {
      const u = new URL(key);
      const kind = crawlKind(u);
      const language = LANGUAGE_FOLDER.exec(u.pathname)?.[1]?.toLowerCase();
      const homeLanguage = LANGUAGE_FOLDER.exec(this.home.pathname)?.[1]?.toLowerCase();
      d = { kind, template: templateOf(u, kind), slug: u.pathname.toLowerCase().split("/").filter(Boolean).at(-1) ?? "", otherLanguage: Boolean(language) && language !== homeLanguage };
      this.info.set(key, d);
    }
    return d;
  }

  take(frontier: Map<string, number>, n: number): string[] {
    const out: string[] = [];
    while (out.length < n) {
      let best: string | null = null;
      let bestScore = -Infinity;
      for (const [key, base] of frontier) {
        const d = this.describe(key);
        const sameKind = this.kinds.get(d.kind) ?? 0;
        if (sameKind >= (KIND_CAPS[d.kind] ?? Infinity)) continue;
        const score =
          base -
          sameKind * 4 -
          (this.templates.get(d.template) ?? 0) * 8 -
          (this.slugs.has(d.slug) ? 30 : 0) - // /residential/drain-cleaning and /commercial/drain-cleaning say the same
          (d.otherLanguage ? 40 : 0) +
          (sameKind === 0 && KEY_KINDS.has(d.kind) ? 25 : 0);
        if (score > bestScore) [best, bestScore] = [key, score];
      }
      if (!best) break;
      const d = this.describe(best);
      this.kinds.set(d.kind, (this.kinds.get(d.kind) ?? 0) + 1);
      this.templates.set(d.template, (this.templates.get(d.template) ?? 0) + 1);
      this.slugs.add(d.slug);
      frontier.delete(best);
      out.push(best);
    }
    return out;
  }
}
