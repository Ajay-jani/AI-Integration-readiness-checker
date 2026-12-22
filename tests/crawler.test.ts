import { describe, expect, it } from "vitest";
import { crawlSite, normaliseForCrawl, scoreUrl } from "@/lib/sources/website/crawler";
import { classifyPageType, extractPage } from "@/lib/sources/website/extract";
import { chunkText, pageEvidence } from "@/lib/sources/website/evidence";
import { documentEvidence } from "@/lib/sources/documents/adapter";
import type { SafeFetchResult } from "@/lib/security/safe-fetch";

const SITE: Record<string, { type: string; body: string; status?: number }> = {
  "https://acme.test/": {
    type: "text/html",
    body: `<html><head><title>Acme Plumbing — Emergency plumbers</title><meta name="description" content="24/7 plumbing for homes and businesses."></head>
      <body><nav><a href="/about">About</a><a href="/services">Services</a><a href="/contact">Contact</a><a href="/blog">Blog</a></nav>
      <main><h1>Fast, reliable plumbing</h1><p>We fix leaks, boilers and drains across the city. Book online or call us any time.</p></main>
      <a href="/private/area">Private</a><a href="/blog/post-1">Post 1</a><a href="/blog/post-2">Post 2</a><a href="/blog/post-3">Post 3</a><a href="/blog/post-4">Post 4</a>
      <a href="https://wa.me/123">WhatsApp</a></body></html>`,
  },
  "https://acme.test/robots.txt": { type: "text/plain", body: "User-agent: *\nDisallow: /private\nSitemap: https://acme.test/sitemap.xml" },
  "https://acme.test/sitemap.xml": { type: "application/xml", body: `<urlset><url><loc>https://acme.test/pricing</loc></url><url><loc>https://acme.test/faq</loc></url></urlset>` },
  "https://acme.test/about": { type: "text/html", body: "<html><head><title>About Acme</title></head><body><main><p>Family business since 1998 serving 3,000 customers a year.</p></main></body></html>" },
  "https://acme.test/services": { type: "text/html", body: "<html><head><title>Services</title></head><body><main><h2>Boiler repair</h2><h2>Drain unblocking</h2></main></body></html>" },
  "https://acme.test/contact": {
    type: "text/html",
    body: `<html><head><title>Contact</title></head><body><form action="/send" method="post"><label for="n">Name</label><input id="n" name="name"><input type="email" name="email"><textarea name="message"></textarea><input type="file" name="photo"></form></body></html>`,
  },
  "https://acme.test/pricing": { type: "text/html", body: "<html><head><title>Pricing</title></head><body><main><p>Call-out fee and hourly rates.</p></main></body></html>" },
  "https://acme.test/faq": { type: "text/html", body: "<html><head><title>FAQ</title></head><body><main><p>Do you cover weekends? Yes.</p></main></body></html>" },
  "https://acme.test/blog": { type: "text/html", body: "<html><head><title>Blog</title></head><body>Articles</body></html>" },
};

const fakeFetch = async (url: URL): Promise<SafeFetchResult> => {
  const page = SITE[url.toString()];
  return {
    requestedUrl: url.toString(),
    finalUrl: url.toString(),
    status: page ? page.status ?? 200 : 404,
    headers: { server: "nginx" },
    setCookieNames: [],
    contentType: page?.type ?? "text/html",
    body: page?.body ?? "<html><title>Not found</title></html>",
    bytes: page?.body.length ?? 0,
    truncated: false,
    redirects: [],
    fetchedAt: new Date().toISOString(),
  };
};

const opts = { maxPages: 8, concurrency: 2, fetch: { maxBytes: 1e6, timeoutMs: 1000, userAgent: "EncircleReadinessBot" }, fetcher: fakeFetch as never };

describe("crawler", () => {
  it("honours robots.txt, uses the sitemap, prioritises business pages and caps blog posts", async () => {
    const r = await crawlSite(new URL("https://acme.test/"), opts);
    const urls = r.pages.map((p) => p.url);
    expect(r.robots.found).toBe(true);
    expect(r.sitemap.urlCount).toBe(2);
    expect(urls).not.toContain("https://acme.test/private/area");
    expect(r.skipped.some((s) => s.reason.includes("robots"))).toBe(true);
    for (const u of ["https://acme.test/about", "https://acme.test/services", "https://acme.test/pricing", "https://acme.test/contact"]) expect(urls).toContain(u);
    expect(urls.filter((u) => u.includes("/blog/post")).length).toBeLessThanOrEqual(3);
    expect(r.pages.length).toBeLessThanOrEqual(8);
    expect(r.pages[0].isHome).toBe(true);
    // External WhatsApp link becomes a detection signal.
    expect(r.pages[0].signals.some((s) => s.ruleId === "whatsapp-link")).toBe(true);
  });

  it("scores and normalises URLs", () => {
    const home = new URL("https://acme.test/");
    expect(normaliseForCrawl("https://other.test/x", home)).toBeNull();
    expect(normaliseForCrawl("https://acme.test/logo.png", home)).toBeNull();
    expect(normaliseForCrawl("https://www.acme.test/about/?utm_source=x", home)?.toString()).toBe("https://www.acme.test/about");
    expect(scoreUrl(new URL("https://acme.test/about"))).toBeGreaterThan(scoreUrl(new URL("https://acme.test/blog/some/deep/post")));
  });
});

describe("extraction & evidence", () => {
  it("extracts forms with purposes, and evidence cites the page", () => {
    const x = extractPage(SITE["https://acme.test/contact"].body, "https://acme.test/contact");
    expect(x.forms[0].purpose).toEqual(expect.arrayContaining(["contact", "file_upload"]));
    expect(x.forms[0].fields[0].label).toBe("Name");
    const ev = pageEvidence({ url: "https://acme.test/contact", isHome: false, pageType: "contact", response: { finalUrl: "https://acme.test/contact" } as never, extracted: x, signals: [] });
    expect(ev.some((e) => e.kind === "form" && e.excerpt.includes("file_upload"))).toBe(true);
  });

  it("does not execute or keep scripts in visible text", () => {
    const x = extractPage(`<html><body><script>alert(1)</script><p>Hello world from Acme Plumbing services.</p></body></html>`, "https://acme.test/");
    expect(x.mainText).not.toContain("alert");
  });

  it("classifies page types", () => {
    expect(classifyPageType("https://a.test/", null, true)).toBe("home");
    expect(classifyPageType("https://a.test/help/returns", null, false)).toBe("support");
    expect(classifyPageType("https://a.test/products/blue-shirt", null, false)).toBe("product_detail");
  });

  it("chunks text at sentence boundaries and marks documents", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} explains a process in detail.`).join(" ");
    const chunks = chunkText(text, 200);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    const docs = documentEvidence("API spec.md", text);
    expect(docs[0].kind).toBe("document_excerpt");
  });
});

describe("page types", () => {
  it("does not mistake a donation page for a help page", async () => {
    const { classifyPageType } = await import("@/lib/sources/website/extract");
    const type = (p: string) => classifyPageType(`https://x.example${p}`, null, false);
    for (const p of ["/support-everglades-institute/", "/help-us-grow"]) expect(type(p), p).toBe("other");
    for (const p of ["/support", "/support/billing", "/help-center", "/home/faq/", "/faq-shipping"]) expect(type(p), p).toBe("support");
  });
});
