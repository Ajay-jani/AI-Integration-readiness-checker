import type { Certainty } from "@/lib/db/schema";
import { RULES, RULES_BY_ID, RULESET_VERSION, type Strength, type TechCategory } from "./rules";

/**
 * Pure, deterministic detection. No network, no LLM.
 *   matchSignals()   -> raw pattern hits for one page/response (become evidence rows)
 *   aggregateSignals() -> one finding per technology with a certainty level derived by fixed rules
 */

export interface DetectionInput {
  url: string;
  headers: Record<string, string>;
  cookieNames: string[];
  html: string;
  scriptSrcs: string[];
  urls: string[]; // stylesheets, iframes, links
  meta: Record<string, string>;
}

export interface Signal {
  ruleId: string;
  patternKey: string; // stable id of the pattern within the rule, e.g. "wordpress#1"
  patternType: string;
  strength: Strength;
  location: string;
  excerpt: string;
  /** Set when an asset-path signal points at a DIFFERENT host (e.g. images from a separate headless CMS). */
  externalHost?: string;
}

const MAX_HTML_SCAN = 2_000_000;

export function matchSignals(input: DetectionInput): Signal[] {
  const out: Signal[] = [];
  const html = input.html.length > MAX_HTML_SCAN ? input.html.slice(0, MAX_HTML_SCAN) : input.html;
  // Inline script code only - used by "script"-scoped patterns so prose that merely mentions a global does not match.
  const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
  const headers = Object.fromEntries(Object.entries(input.headers).map(([k, v]) => [k.toLowerCase(), v]));

  for (const rule of RULES) {
    rule.patterns.forEach((p, i) => {
      const patternKey = `${rule.id}#${i}`;
      const push = (location: string, excerpt: string, externalHost?: string) =>
        out.push({ ruleId: rule.id, patternKey, patternType: p.type, strength: p.strength, location, excerpt: excerpt.slice(0, 300), ...(externalHost ? { externalHost } : {}) });

      switch (p.type) {
        case "header": {
          const v = headers[p.name.toLowerCase()];
          if (v != null && (!p.value || p.value.test(v))) push(`${input.url} - response header "${p.name}"`, `${p.name}: ${v}`);
          break;
        }
        case "cookie": {
          const c = input.cookieNames.find((n) => p.name.test(n));
          if (c) push(`${input.url} - Set-Cookie`, `cookie name: ${c}`);
          break;
        }
        case "script": {
          const s = input.scriptSrcs.find((src) => p.src.test(src));
          if (s) push(`${input.url} - <script src>`, s);
          break;
        }
        case "url": {
          const u = input.urls.find((href) => p.href.test(href));
          if (u) push(`${input.url} - linked resource`, u);
          break;
        }
        case "meta": {
          const v = input.meta[p.name.toLowerCase()];
          if (v && p.content.test(v)) push(`${input.url} - <meta name="${p.name}">`, `${p.name}: ${v}`);
          break;
        }
        case "html": {
          const m = p.regex.exec(p.scope === "script" ? inlineScripts : html);
          const source = p.scope === "script" ? inlineScripts : html;
          if (m) {
            const start = Math.max(0, m.index - 60);
            const snippet = source.slice(start, m.index + m[0].length + 60).replace(/\s+/g, " ");
            // If the match is part of an absolute URL on another host, record that host.
            const urlHost = /https?:\/\/([a-z0-9.-]+)[^\s"'<>]*$/i.exec(source.slice(Math.max(0, m.index - 200), m.index))?.[1]?.toLowerCase();
            const pageHost = new URL(input.url).hostname.toLowerCase().replace(/^www\./, "");
            const external = urlHost && urlHost.replace(/^www\./, "") !== pageHost ? urlHost : undefined;
            push(`${input.url} - page source (${p.label})${external ? ` on ${external}` : ""}`, snippet, external);
          }
          break;
        }
      }
    });
  }
  return out;
}

export interface SignalWithEvidence extends Signal {
  evidenceId: string;
}

export interface TechFinding {
  ruleId: string;
  name: string;
  category: TechCategory;
  certainty: Certainty;
  confidence: number;
  evidenceIds: string[];
  reasons: string[];
  limitations: string;
  method: string;
  integration?: string;
  externalHosts?: string[];
}

/**
 * Certainty rules (documented in docs/ANALYSIS_PIPELINE.md):
 *  - any decisive signal                          -> confirmed (0.95)
 *  - >= 2 distinct strong patterns                -> confirmed (0.9)
 *  - 1 strong pattern                             -> inferred  (0.75)
 *  - weak only                                    -> possible  (0.45, 0.55 if >= 2 distinct)
 *  - implied by a confirmed/inferred technology   -> inferred  (0.7) unless already higher
 */
/** `site` (final page addresses) lets the rules tell the site's own platform from a system that runs only one section. */
export function aggregateSignals(signals: SignalWithEvidence[], site?: { home: string; pages: string[] }): TechFinding[] {
  const sectionOnly = new Set<string>();
  const byRule = new Map<string, SignalWithEvidence[]>();
  for (const s of signals) byRule.set(s.ruleId, [...(byRule.get(s.ruleId) ?? []), s]);

  const results = new Map<string, TechFinding>();
  for (const [ruleId, list] of byRule) {
    const rule = RULES_BY_ID.get(ruleId);
    if (!rule) continue;
    const distinct = (strength: Strength) => new Set(list.filter((s) => s.strength === strength).map((s) => s.patternKey)).size;
    const decisive = distinct("decisive");
    const strong = distinct("strong");
    const weak = distinct("weak");

    let certainty: Certainty;
    let confidence: number;
    if (decisive > 0) [certainty, confidence] = ["confirmed", 0.95];
    else if (strong >= 2) [certainty, confidence] = ["confirmed", 0.9];
    else if (strong === 1) [certainty, confidence] = ["inferred", 0.75];
    else [certainty, confidence] = ["possible", weak >= 2 ? 0.55 : 0.45];

    const spoofable = list.every((s) => s.patternType === "header" || s.patternType === "meta");
    const externalHosts = [...new Set(list.map((s) => s.externalHost).filter(Boolean))] as string[];
    const allExternal = list.every((s) => s.externalHost);
    // Seen only on another host (e.g. images served by a separate CMS): says nothing certain about THIS site's platform.
    if (allExternal) [certainty, confidence] = ["possible", Math.min(confidence, 0.4)];
    // E.g. a WordPress store finder under /locations on a site built with something else: true there, not for the whole site.
    const onPage = (url: string) => list.some((s) => !s.externalHost && s.location.startsWith(`${url} - `));
    const seenOn = site && (rule.category === "cms" || rule.category === "headless_cms") && !allExternal && !onPage(site.home) ? site.pages.filter(onPage) : null;
    const partOfSite = seenOn && seenOn.length < site!.pages.length / 2 ? seenOn : null;
    if (partOfSite) {
      [certainty, confidence] = ["possible", Math.min(confidence, 0.5)];
      sectionOnly.add(ruleId);
    }
    results.set(ruleId, {
      ruleId,
      name: rule.name,
      category: rule.category,
      certainty,
      confidence,
      evidenceIds: [...new Set(list.map((s) => s.evidenceId))],
      reasons: [`${decisive} decisive, ${strong} strong, ${weak} weak signal pattern(s) matched`],
      limitations: [
        "Detected from public responses only; it does not reveal internal systems.",
        spoofable ? "All signals are headers/meta tags, which site owners can change or spoof." : "",
        allExternal ? `Observed only on a different host (${externalHosts.join(", ")}): likely a separate system (e.g. a headless CMS or asset server), not necessarily this site's own platform.` : "",
        partOfSite ? `Seen on ${partOfSite.length} of ${site!.pages.length} pages read and not on the home page: it probably runs only part of the site${partOfSite[0] ? ` (e.g. ${new URL(partOfSite[0]).pathname})` : ""}.` : "",
        rule.category === "framework" ? "Frontend framework says little about the backend that holds business data." : "",
      ]
        .filter(Boolean)
        .join(" "),
      method: `rule:${ruleId}@${RULESET_VERSION}`,
      integration: rule.integration,
      externalHosts: allExternal ? externalHosts : undefined,
    });
  }

  // Implications (e.g. WooCommerce => WordPress), applied after direct evidence.
  for (const f of [...results.values()]) {
    if (f.certainty !== "confirmed" && f.certainty !== "inferred") continue;
    for (const impliedId of RULES_BY_ID.get(f.ruleId)?.implies ?? []) {
      const implied = RULES_BY_ID.get(impliedId);
      if (!implied) continue;
      const existing = results.get(impliedId);
      if (sectionOnly.has(impliedId) || (existing && existing.confidence >= 0.7)) continue;
      results.set(impliedId, {
        ruleId: impliedId,
        name: implied.name,
        category: implied.category,
        certainty: "inferred",
        confidence: 0.7,
        evidenceIds: [...new Set([...(existing?.evidenceIds ?? []), ...f.evidenceIds])],
        reasons: [`Implied by ${f.name} (${f.certainty})`, ...(existing?.reasons ?? [])],
        limitations: `Inferred because ${f.name} runs on ${implied.name}; not observed directly.`,
        method: `rule:implies:${f.ruleId}->${impliedId}@${RULESET_VERSION}`,
        integration: implied.integration,
      });
    }
  }

  // The generic AI-wording heuristic is only meaningful when no real AI assistant is detected.
  const realAi = [...results.values()].some((f) => f.category === "ai_assistant" && f.ruleId !== "generic-ai-wording");
  if (realAi) results.delete("generic-ai-wording");

  return [...results.values()].sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name));
}
