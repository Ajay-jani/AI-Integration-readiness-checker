import { describe, expect, it } from "vitest";
import { crawlSite, sampleByTemplate } from "@/lib/sources/website/crawler";
import { classifyPageType } from "@/lib/sources/website/extract";
import { buildOnExisting, existingChat } from "@/lib/intel/existing-tools";
import { aggregateSignals } from "@/lib/detect/engine";
import { plainWords } from "@/lib/intel/plain-words";
import { missingText, pagesReadText } from "@/lib/report/plain";
import { renderAuditPdfLite } from "@/lib/report/pdf-lite";
import { computeReadiness } from "@/lib/scoring/readiness";
import type { PublicReport } from "@/lib/report/public";
import type { OpportunityDraft } from "@/lib/intel/schemas";
import type { SafeFetchResult } from "@/lib/security/safe-fetch";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";

const H = "https://big.test";
const xml = (urls: string[]) => `<urlset>${urls.map((u) => `<url><loc>${H}${u}</loc><image:image><image:loc>${H}/x.jpg</image:loc></image:image></url>`).join("")}</urlset>`;
const range = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i));

/** 3,000+ pages in five sitemap files; the help page is in the last one. */
const MAPS: Record<string, string> = {
  "/sitemap.xml": `<sitemapindex>${range(5, (i) => `<sitemap><loc>${H}/map-${i}.xml</loc></sitemap>`).join("")}</sitemapindex>`,
  "/map-0.xml": xml(range(1000, (i) => `/products/lock-${i}`)),
  "/map-1.xml": xml(range(1000, (i) => `/products/key-${i}`)),
  "/map-2.xml": xml(range(1000, (i) => `/locations/town-${i}`)),
  "/map-3.xml": xml(range(300, (i) => `/blog/post-${i}`)),
  "/map-4.xml": xml(["/frequently-asked-questions", "/pricing", ...range(40, (i) => `/services/service-${i}`)]),
};
const site = (status: (path: string) => number, maps = MAPS) => async (url: URL): Promise<SafeFetchResult> => {
  const map = maps[url.pathname];
  const code = url.pathname === "/robots.txt" ? 404 : status(url.pathname);
  return {
    requestedUrl: url.toString(), finalUrl: url.toString(), status: map ? 200 : code, headers: {}, setCookieNames: [],
    contentType: map ? "application/xml" : "text/html", body: map ?? (url.pathname.endsWith(".xml") ? "" : `<html><head><title>Page</title></head><body><nav><a href="/about">About</a></nav><p>Text of ${url.pathname}</p></body></html>`),
    bytes: 10, truncated: false, redirects: [], fetchedAt: new Date().toISOString(),
  };
};
const crawl = (fetcher: ReturnType<typeof site>, maxPages = 50) => crawlSite(new URL(`${H}/`), { maxPages, concurrency: 4, fetch: { maxBytes: 1e6, timeoutMs: 1000, userAgent: "Bot" }, fetcher: fetcher as never });

describe("sites with thousands of pages", () => {
  it("counts the whole sitemap and reads a few pages of every kind", async () => {
    const r = await crawl(site(() => 200));
    expect(r.sitemap).toEqual({ found: true, urlCount: 3342, complete: true });
    const paths = r.pages.map((p) => new URL(p.url).pathname);
    const count = (re: RegExp) => paths.filter((p) => re.test(p)).length;
    for (const p of ["/about", "/pricing", "/frequently-asked-questions"]) expect(paths.slice(0, 12), p).toContain(p);
    expect(count(/^\/products\//)).toBeGreaterThan(0);
    expect(count(/^\/products\//)).toBeLessThanOrEqual(8);
    expect(count(/^\/locations\//)).toBeGreaterThan(0);
    expect(count(/^\/locations\//)).toBeLessThanOrEqual(4);
    expect(count(/^\/services\//)).toBeGreaterThan(4);
    expect(paths.length).toBeLessThanOrEqual(50);
  });

  it("calls the count a minimum when part of the sitemap cannot be read", async () => {
    const maps = { ...MAPS };
    delete maps["/map-2.xml"];
    const r = await crawl(site((p) => (p === "/map-2.xml" ? 500 : 200), maps), 5);
    expect(r.sitemap).toEqual({ found: true, urlCount: 2342, complete: false });
  });

  it("keeps the one-off pages when it samples a long list", () => {
    const urls = [...range(5000, (i) => `${H}/products/p-${i}`), `${H}/faq`];
    const s = sampleByTemplate(urls);
    expect(s).toContain(`${H}/faq`);
    expect(s.length).toBe(41);
  });

  it("recognises help, contact and company pages by address", () => {
    const type = (p: string) => classifyPageType(`${H}${p}`, null, false);
    expect(type("/about/faq")).toBe("support");
    expect(type("/about/contact-us")).toBe("contact");
    expect(type("/company")).toBe("about");
    expect(type("/manuals/company-taxation-manual")).not.toBe("about");
    expect(type("/residential-services/drain-cleaning")).toBe("services");
  });
});

describe("sites that refuse the scanner", () => {
  it("reports a refusal instead of an empty page", async () => {
    const r = await crawl(site(() => 403));
    expect(r.blocked).toEqual({ status: 403 });
    expect(r.pages).toHaveLength(0);
  });
  it("stops when the site starts refusing, and does not call those pages broken", async () => {
    let n = 0;
    const r = await crawl(site((p) => (p === "/" || p.endsWith(".xml") || ++n <= 8 ? 200 : 403)));
    expect(r.blocked).not.toBeNull();
    expect(r.broken).toHaveLength(0);
    expect(n).toBeLessThan(25);
    expect(r.pages.length).toBeGreaterThan(5);
  });
  it("treats a missing home page as an error page, not a refusal", async () => {
    const r = await crawl(site(() => 404));
    expect(r.blocked).toBeNull();
    expect(r.broken[0].status).toBe(404);
  });
});

describe("honest page counts", () => {
  it("says how much of the site was read", () => {
    expect(pagesReadText(50, { urlCount: 3342, complete: true })).toBe("We read 50 key pages out of about 3,300");
    expect(pagesReadText(50, { urlCount: 20000, complete: false })).toBe("We read 50 key pages out of at least 20,000");
    expect(pagesReadText(25, { urlCount: 274, complete: false })).toBe("We read 25 key pages out of at least 270");
    expect(pagesReadText(12, { urlCount: 10, complete: true })).toBe("We read 12 pages of your public website");
    expect(pagesReadText(1, null)).toBe("We read 1 page of your public website");
  });
  it("never claims a page does not exist", () => {
    expect(missingText("Help / FAQ pages")).toBe("- not seen on the pages we read");
    expect(missingText("No chat or support widget")).toBe("");
  });
});

const idea = (over: Partial<OpportunityDraft> = {}) => ({ categoryId: "assistant", title: "24/7 answers", proposedCapability: "Answers questions.", integrationPoint: "Widget on the site.", connection: "embed", ...over }) as OpportunityDraft;
const intercom = { key: "intercom", label: "Intercom", category: "live_chat", certainty: "confirmed", refs: ["E9"] };

describe("ideas build on tools the site already has", () => {
  it("turns a second chat window into an addition to the existing chat", () => {
    const { op, refs } = buildOnExisting(idea(), ["E1"], existingChat([intercom]));
    expect(op).toMatchObject({ buildsOn: "Intercom", connection: "api" });
    expect(op.proposedCapability).toContain("Intercom chat you already have");
    expect(refs).toEqual(["E9", "E1"]);
  });
  it("leaves other ideas alone, and ignores uncertain tools and WhatsApp links", () => {
    expect(buildOnExisting(idea({ categoryId: "search" }), ["E1"], existingChat([intercom])).op.connection).toBe("embed");
    expect(existingChat([{ ...intercom, certainty: "possible" }, { ...intercom, key: "whatsapp-link" }])).toBeNull();
  });
  it("replaces 'natural-language'", () => {
    expect(plainWords("Natural-Language Hardware Search")).toBe("Everyday-language Hardware Search");
  });
});

describe("PDF closing box", () => {
  it("never leaves the last page almost empty, whatever the length of the ideas", async () => {
    const readiness = computeReadiness({ technologies: [], capabilities: [], pages: [], sitemap: { found: true, urlCount: 3342, complete: true }, textChars: 9000 });
    const card = (n: number, i: number) => ({ id: `c${i}`, title: "Idea", category: "a", whatItDoes: "Answers questions from your pages. ".repeat(n), howItPlugsIn: "x", connection: "api" as const, connectionLabel: "x", howWeAddIt: "We connect it.", businessValue: "Saves time.", effort: "small" as const, effortLabel: "Quick win", feasibility: "ready", matchesObjective: false, basedOn: [], source: "ai" as const });
    for (let n = 1; n <= 40; n += 3) {
      const r = { id: "x", url: H, host: "big.test", status: "completed", error: null, createdAt: new Date(), completedAt: new Date(), businessName: "Big", objectiveLabel: null, businessType: null, pagesAnalysed: 50, sitemap: { urlCount: 3342, complete: true }, readiness, ideasUnfinished: false, pdfReady: true, lead: null, cards: [0, 1, 2].map((i) => card(n, i)) } satisfies PublicReport;
      const doc = await PDFDocument.load(await renderAuditPdfLite(r));
      const last = doc.getPages().at(-1)!;
      // Every line of text is one "Tj" command: a page with only the closing box, the note and the footer has about six.
      const c = last.node.Contents()!;
      const streams = c instanceof PDFArray ? c.asArray().map((x) => doc.context.lookup(x)) : [c];
      const ops = streams.map((x) => Buffer.from(decodePDFRawStream(x as PDFRawStream).decode()).toString("latin1")).join("\n");
      expect((ops.match(/\bTj\b/g) ?? []).length, `length ${n}`).toBeGreaterThan(9);
      expect(doc.getPageCount(), `length ${n}`).toBeLessThanOrEqual(6);
    }
  });
});

describe("a system that runs only one section", () => {
  const wp = (path: string, i: number) => ({ ruleId: "wordpress", patternKey: "wordpress#0", patternType: "html", strength: "decisive" as const, location: `${H}${path} - page source`, excerpt: "/wp-content/", evidenceId: `e${i}` });
  const pages = ["/", "/about", "/services", "/faq", "/locations/a", "/locations/b"].map((p) => H + p);
  const find = (paths: string[]) => aggregateSignals(paths.map(wp), { home: `${H}/`, pages }).find((f) => f.ruleId === "wordpress")!;
  it("is not called the platform of the whole site", () => {
    const f = find(["/locations/a", "/locations/b"]);
    expect(f.certainty).toBe("possible");
    expect(f.limitations).toContain("only part of the site");
  });
  it("stays confirmed when the home page or most pages show it", () => {
    expect(find(["/"]).certainty).toBe("confirmed");
    expect(find(["/about", "/services", "/faq", "/locations/a"]).certainty).toBe("confirmed");
  });
});
