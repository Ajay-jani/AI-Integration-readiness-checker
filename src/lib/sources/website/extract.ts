import * as cheerio from "cheerio";

/**
 * Deterministic extraction from untrusted HTML. Nothing is executed; we only parse.
 * Output is plain data that later stages store as evidence.
 */

export interface ExtractedForm {
  action: string | null;
  method: string;
  fields: { type: string; name: string; label: string | null }[];
  purpose: string[]; // heuristic tags: contact, search, login, signup, newsletter, quote, booking, checkout
}

export interface ExtractedPage {
  title: string | null;
  metaDescription: string | null;
  lang: string | null;
  canonical: string | null;
  generator: string[];
  meta: Record<string, string>;
  headings: { level: number; text: string }[];
  mainText: string;
  navLabels: string[];
  internalLinks: { url: string; text: string }[];
  externalHosts: string[];
  scriptSrcs: string[];
  stylesheetHrefs: string[];
  iframeSrcs: string[];
  forms: ExtractedForm[];
  jsonLd: { types: string[]; summary: string }[];
  signals: {
    hasSearch: boolean;
    hasLogin: boolean;
    hasCart: boolean;
    hasBookingLink: boolean;
    hasNewsletter: boolean;
    clientRenderedShell: boolean; // very little server HTML text: content probably built by JS
  };
}

const MAX_TEXT = 20_000;
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim();

export function extractPage(html: string, pageUrl: string): ExtractedPage {
  const $ = cheerio.load(html);
  const base = new URL(pageUrl);
  const abs = (href: string | undefined): string | null => {
    if (!href) return null;
    try {
      const u = new URL(href, base);
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      u.hash = "";
      return u.toString();
    } catch {
      return null;
    }
  };

  const meta: Record<string, string> = {};
  $("meta").each((_, el) => {
    const key = ($(el).attr("name") ?? $(el).attr("property") ?? $(el).attr("http-equiv") ?? "").toLowerCase();
    const content = $(el).attr("content");
    if (key && content && Object.keys(meta).length < 80) meta[key] = clean(content).slice(0, 500);
  });
  const generator = $('meta[name="generator" i]')
    .map((_, el) => clean($(el).attr("content") ?? ""))
    .get()
    .filter(Boolean);

  const scriptSrcs = uniq($("script[src]").map((_, el) => abs($(el).attr("src"))).get()).slice(0, 150);
  const stylesheetHrefs = uniq($('link[rel~="stylesheet"]').map((_, el) => abs($(el).attr("href"))).get()).slice(0, 80);
  const iframeSrcs = uniq($("iframe[src]").map((_, el) => abs($(el).attr("src"))).get()).slice(0, 40);

  const jsonLd: ExtractedPage["jsonLd"] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text();
    if (raw.length > 200_000 || jsonLd.length >= 15) return;
    try {
      const parsed = JSON.parse(raw);
      const nodes = flattenJsonLd(parsed);
      for (const n of nodes.slice(0, 10)) {
        const t = n["@type"];
        const types = (Array.isArray(t) ? t : t != null ? [t] : []).map(String).slice(0, 5);
        jsonLd.push({ types, summary: summariseJsonLd(n) });
      }
    } catch {
      /* invalid JSON-LD is common; ignore */
    }
  });

  const forms: ExtractedForm[] = [];
  $("form").each((_, el) => {
    if (forms.length >= 20) return;
    const f = $(el);
    const fields: ExtractedForm["fields"] = [];
    f.find("input, select, textarea").each((_, inp) => {
      const i = $(inp);
      const type = (i.attr("type") ?? inp.tagName).toLowerCase();
      if (["hidden", "submit", "button", "image", "reset"].includes(type) || fields.length >= 30) return;
      const idAttr = i.attr("id");
      const label = idAttr ? clean($(`label[for="${cssEscape(idAttr)}"]`).first().text()) || null : null;
      fields.push({
        type,
        name: clean(i.attr("name") ?? i.attr("placeholder") ?? i.attr("aria-label") ?? "").slice(0, 60),
        label: label?.slice(0, 80) ?? null,
      });
    });
    const action = abs(f.attr("action"));
    forms.push({ action, method: (f.attr("method") ?? "get").toLowerCase(), fields, purpose: classifyForm(f.attr("role"), action, fields, clean(f.text()).slice(0, 300)) });
  });

  const navLabels = uniq(
    $("nav a, header a")
      .map((_, el) => clean($(el).text()))
      .get()
      .filter((t) => t.length > 1 && t.length < 40),
  ).slice(0, 60);

  const internalLinks: { url: string; text: string }[] = [];
  const externalHosts = new Set<string>();
  const seen = new Set<string>();
  $("a[href]").each((_, el) => {
    const u = abs($(el).attr("href"));
    if (!u) return;
    const parsed = new URL(u);
    if (sameSite(parsed.hostname, base.hostname)) {
      if (!seen.has(u) && internalLinks.length < 400) {
        seen.add(u);
        internalLinks.push({ url: u, text: clean($(el).text()).slice(0, 80) });
      }
    } else if (externalHosts.size < 100) {
      externalHosts.add(parsed.hostname.toLowerCase());
    }
  });

  const headings: { level: number; text: string }[] = [];
  $("h1, h2, h3").each((_, el) => {
    const text = clean($(el).text());
    if (text && headings.length < 60) headings.push({ level: Number(el.tagName.slice(1)), text: text.slice(0, 200) });
  });

  // Visible text: drop non-content elements, keep reading order.
  const body = $("body").clone();
  body.find("script, style, noscript, svg, template, iframe, canvas, video, audio, object, embed").remove();
  const mainRoot = body.find("main").length ? body.find("main").first() : body;
  const mainText = clean(mainRoot.text()).slice(0, MAX_TEXT);

  const lowerHtmlLinks = internalLinks.map((l) => l.url.toLowerCase());
  const anyLink = (re: RegExp) => lowerHtmlLinks.some((u) => re.test(new URL(u).pathname));
  const title = clean($("title").first().text()) || null;

  return {
    title: title?.slice(0, 300) ?? null,
    metaDescription: meta["description"] ?? meta["og:description"] ?? null,
    lang: $("html").attr("lang") ?? null,
    canonical: abs($('link[rel="canonical"]').attr("href")),
    generator,
    meta,
    headings,
    mainText,
    navLabels,
    internalLinks,
    externalHosts: [...externalHosts],
    scriptSrcs,
    stylesheetHrefs,
    iframeSrcs,
    forms,
    jsonLd,
    signals: {
      hasSearch: forms.some((f) => f.purpose.includes("search")) || $('input[type="search"]').length > 0,
      hasLogin: forms.some((f) => f.purpose.includes("login")) || anyLink(/\/(login|signin|sign-in|account|my-account)(\/|$)/),
      hasCart: anyLink(/\/(cart|basket|checkout)(\/|$)/),
      hasBookingLink: anyLink(/\/(book|booking|appointments?|schedule|reserve)(\/|$)/) || iframeSrcs.some((s) => /calendly|acuityscheduling|hubspot\.com\/meetings/.test(s)),
      hasNewsletter: forms.some((f) => f.purpose.includes("newsletter")),
      clientRenderedShell: mainText.length < 200 && scriptSrcs.length > 0,
    },
  };
}

export function sameSite(a: string, b: string): boolean {
  const strip = (h: string) => h.toLowerCase().replace(/^www\./, "");
  return strip(a) === strip(b);
}

function classifyForm(role: string | undefined, action: string | null, fields: ExtractedForm["fields"], text: string): string[] {
  const tags = new Set<string>();
  const blob = `${role ?? ""} ${action ?? ""} ${fields.map((f) => `${f.type} ${f.name} ${f.label ?? ""}`).join(" ")} ${text}`.toLowerCase();
  const types = fields.map((f) => f.type);
  if (role === "search" || types.includes("search") || /\bsearch\b|[?&]s=|\bq\b/.test(blob)) tags.add("search");
  if (types.includes("password")) tags.add(/confirm|register|sign ?up|create/.test(blob) ? "signup" : "login");
  // Whole-word patterns only: substrings caused false tags ("facebook" → booking, "update" → date, "profile" → file).
  if (/\b(newsletter|subscribe)\b/.test(blob) && fields.length <= 3) tags.add("newsletter");
  if (types.includes("textarea") || /\b(message|enquiry|inquiry|contact)\b/.test(blob)) tags.add("contact");
  if (/\b(quote|estimate|budget)\b/.test(blob)) tags.add("quote");
  if (types.some((t) => t === "date" || t === "datetime-local" || t === "time") || /\b(book(ing)?|appointments?|reservations?|reserve|time ?slots?)\b/.test(blob)) tags.add("booking");
  if (/\b(checkout|card number|billing address)\b/.test(blob)) tags.add("checkout");
  if (types.includes("file") || /\b(upload|attach(ment)?s?)\b/.test(blob)) tags.add("file_upload");
  return [...tags];
}

function flattenJsonLd(input: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const visit = (n: unknown) => {
    if (out.length > 30 || !n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(visit);
    const obj = n as Record<string, unknown>;
    if (obj["@graph"]) visit(obj["@graph"]);
    if (obj["@type"]) out.push(obj);
  };
  visit(input);
  return out;
}

function summariseJsonLd(n: Record<string, unknown>): string {
  const pick = ["@type", "name", "description", "url", "telephone", "priceRange", "address", "areaServed", "offers", "brand", "sameAs", "openingHours"];
  const parts: string[] = [];
  for (const k of pick) {
    const v = n[k];
    if (v == null) continue;
    const s = typeof v === "string" ? v : JSON.stringify(v);
    parts.push(`${k}: ${clean(s).slice(0, 160)}`);
  }
  return parts.join(" | ").slice(0, 700);
}

function uniq<T>(arr: (T | null)[]): T[] {
  return [...new Set(arr.filter((x): x is T => x != null))];
}

function cssEscape(v: string): string {
  return v.replace(/["\\]/g, "\\$&");
}

/** Heuristic page-type classification from URL + title (deterministic, cheap). */
export function classifyPageType(url: string, title: string | null, isHome: boolean): string {
  if (isHome) return "home";
  const p = new URL(url).pathname.toLowerCase();
  const t = (title ?? "").toLowerCase();
  const rules: [string, RegExp][] = [
    // Before "about": /about/faq is a help page and /about/contact-us a contact page
    ["support", /\/(faqs?|frequently-asked(-questions)?)(\/|$|-|\.html?$)/],
    ["contact", /\/(contact|contact-us|get-in-touch)(\/|$|\.html?$)/],
    // "/company-taxation-manual" is not about the company
    ["about", /\/((about|who-we-are|our-story|team)(\/|$|-)|company(\/|$|-(profile|history|overview|info)))/],
    ["pricing", /\/(pricing|plans|price)(\/|$|-)/],
    ["contact", /\/(contact|get-in-touch|enquir|inquir)/],
    // "/support-our-park" and "/help-us" ask for donations; only "/support", "/support-center" and the like are help pages
    ["support", /\/((support|help)(\/|$|-(cent(er|re)|desk|portal|hub|docs|articles|topics))|(faqs?|knowledge|kb)(\/|$|-))/],
    ["docs", /\/(docs|documentation|developers?|api|reference)(\/|$|-)/],
    ["services", /\/((?!customer-)[a-z]+-services(?=\/|$)|services?|solutions?|what-we-do|capabilities|industries)(\/|$|-)/],
    ["product_detail", /\/(products?|item|shop)\/[^/]+/],
    ["products", /\/(products?|shop|store|collections?|catalog|catalogue)(\/|$)/],
    ["careers", /\/(careers|jobs|join-us|work-with-us)(\/|$|-)/],
    ["blog_post", /\/(blog|news|articles?|insights|resources)\/[^/]+/],
    ["blog_index", /\/(blog|news|articles?|insights|resources)(\/|$)/],
    ["case_studies", /\/(case-studies|customers|portfolio|work)(\/|$|\.html?$)/],
    ["legal", /\/(privacy|terms|cookie|legal|gdpr|accessibility)/],
    ["account", /\/(login|signin|account|my-account|register|signup)/],
    ["booking", /\/(book|booking|appointments?|reserve|schedule)/],
  ];
  for (const [type, re] of rules) if (re.test(p)) return type;
  // Service pages without a /services/ prefix, e.g. /web-development or /ai-chatbot-development.html
  if (/(development|design|consulting|automation|maintenance|marketing|optimi[sz]ation|seo|repair|installation|cleaning|treatment|therapy|integration|hosting|audit)(\.html?)?$/.test(p)) return "services";
  if (/^faqs?\b|frequently asked/.test(t)) return "support";
  if (/pricing|plans/.test(t)) return "pricing";
  if (/about us/.test(t)) return "about";
  if (/contact/.test(t)) return "contact";
  return "other";
}
