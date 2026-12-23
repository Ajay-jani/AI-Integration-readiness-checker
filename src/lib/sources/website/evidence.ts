import { createHash } from "node:crypto";
import type { EvidenceKind } from "@/lib/db/schema";
import type { CrawledPage, CrawlReport } from "./crawler";

/** Turns crawl output into immutable, citable evidence drafts (no DB access here - pure and testable). */

export interface EvidenceDraft {
  kind: EvidenceKind;
  location: string;
  excerpt: string;
  pageUrl?: string;
  signal?: { ruleId: string; patternKey: string; patternType: string; strength: string; externalHost?: string };
}

const KEY_PAGE_TYPES = new Set(["home", "about", "services", "products", "pricing", "support", "docs", "contact", "booking", "case_studies"]);
const SIGNAL_KIND: Record<string, EvidenceKind> = { header: "http_header", cookie: "cookie", script: "script_src", url: "link", meta: "meta_tag", html: "html_marker" };

export function evidenceHash(d: Pick<EvidenceDraft, "kind" | "location" | "excerpt">): string {
  return createHash("sha256").update(`${d.kind}|${d.location}|${d.excerpt}`).digest("hex").slice(0, 40);
}

/** Splits text into ~maxLen chunks at sentence boundaries. */
export function chunkText(text: string, maxLen = 700): string[] {
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
  const chunks: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + " " + s).trim().length > maxLen && cur) {
      chunks.push(cur.trim());
      cur = s;
    } else cur = `${cur} ${s}`;
    while (cur.length > maxLen * 1.5) {
      chunks.push(cur.slice(0, maxLen).trim());
      cur = cur.slice(maxLen);
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks.filter((c) => c.length >= 40);
}

export function pageEvidence(page: CrawledPage): EvidenceDraft[] {
  const url = page.response.finalUrl;
  const x = page.extracted;
  const out: EvidenceDraft[] = [];

  for (const s of page.signals) {
    out.push({
      kind: SIGNAL_KIND[s.patternType] ?? "html_marker",
      location: s.location,
      excerpt: s.excerpt,
      pageUrl: url,
      signal: { ruleId: s.ruleId, patternKey: s.patternKey, patternType: s.patternType, strength: s.strength, ...(s.externalHost ? { externalHost: s.externalHost } : {}) },
    });
  }
  if (!x) return out;
  // Content that only exists after JavaScript runs is labelled, so reviewers know how it was obtained.
  const via = page.rendered ? " (rendered by headless browser)" : "";

  if (x.title || x.metaDescription) {
    out.push({ kind: "text_excerpt", location: `${url} - <title> / meta description`, excerpt: [x.title, x.metaDescription].filter(Boolean).join(" - "), pageUrl: url });
  }
  const heads = x.headings.slice(0, 14).map((h) => h.text);
  if (heads.length) out.push({ kind: "text_excerpt", location: `${url} - headings (h1–h3)${via}`, excerpt: heads.join(" | ").slice(0, 900), pageUrl: url });

  const maxChunks = page.isHome ? 6 : KEY_PAGE_TYPES.has(page.pageType) ? 5 : 2;
  chunkText(x.mainText)
    .slice(0, maxChunks)
    .forEach((c, i) => out.push({ kind: "text_excerpt", location: `${url} - page text (part ${i + 1})${via}`, excerpt: c, pageUrl: url }));

  x.forms.slice(0, 6).forEach((f, i) => {
    const fields = f.fields.map((fl) => `${fl.label || fl.name || "unnamed"} (${fl.type})`).join(", ");
    out.push({
      kind: "form",
      location: `${url} - form #${i + 1}`,
      excerpt: `Form purpose: ${f.purpose.join(", ") || "unclear"}. Method ${f.method.toUpperCase()}${f.action ? ` → ${new URL(f.action).pathname}` : ""}. Fields: ${fields || "none visible"}.`.slice(0, 700),
      pageUrl: url,
    });
  });
  x.jsonLd.slice(0, 6).forEach((j, i) => out.push({ kind: "structured_data", location: `${url} - JSON-LD #${i + 1}`, excerpt: j.summary, pageUrl: url }));
  if (page.isHome && x.navLabels.length) {
    out.push({ kind: "link", location: `${url} - main navigation`, excerpt: `Navigation: ${x.navLabels.slice(0, 40).join(" | ")}`.slice(0, 900), pageUrl: url });
  }
  return out;
}

export function siteEvidence(report: CrawlReport): EvidenceDraft[] {
  const origin = report.finalHomeUrl ?? report.startUrl;
  const out: EvidenceDraft[] = [];
  out.push({
    kind: "robots",
    location: `${new URL("/robots.txt", origin)}`,
    excerpt: report.robots.found
      ? `robots.txt present; ${report.robots.disallowedForUs} page(s) skipped because robots.txt disallows them${report.robots.crawlDelay ? `; crawl-delay ${report.robots.crawlDelay}s` : ""}.`
      : "No robots.txt found (crawling allowed by default).",
  });
  out.push({
    kind: "sitemap",
    location: `${origin} - sitemap`,
    excerpt: report.sitemap.found ? `Sitemap lists ${report.sitemap.complete ? "" : "at least "}${report.sitemap.urlCount} URL(s).` : "No XML sitemap found.",
  });
  if (report.broken.length) {
    out.push({
      kind: "link",
      location: `${origin} - broken links found while crawling`,
      excerpt: `${report.broken.length} linked page(s) return an error: ${report.broken.slice(0, 12).map((b) => `${new URL(b.url).pathname} (HTTP ${b.status})`).join(", ")}${report.broken.length > 12 ? ", …" : ""}`,
    });
  }
  return out;
}
