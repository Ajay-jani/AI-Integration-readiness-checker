import { describe, expect, it } from "vitest";
import * as cheerio from "cheerio";
import { aggregateSignals, matchSignals } from "@/lib/detect/engine";
import { RULES } from "@/lib/detect/rules";
import { DETECTION_CASES, type DetectionCase } from "./fixtures/detection-cases";

const RANK = { possible: 1, inferred: 2, confirmed: 3 } as const;

export function runCase(c: DetectionCase) {
  const $ = cheerio.load(c.html);
  const scriptSrcs = $("script[src]").map((_, el) => new URL($(el).attr("src")!, c.url).toString()).get();
  const urls = $("link[href], iframe[src], a[href]").map((_, el) => new URL(($(el).attr("href") ?? $(el).attr("src"))!, c.url).toString()).get();
  const meta: Record<string, string> = {};
  $("meta[name]").each((_, el) => {
    // Multiple generator tags: keep them all searchable by joining.
    const k = $(el).attr("name")!.toLowerCase();
    meta[k] = meta[k] ? `${meta[k]} | ${$(el).attr("content")}` : $(el).attr("content") ?? "";
  });
  const signals = matchSignals({ url: c.url, headers: c.headers, cookieNames: c.cookies, html: c.html, scriptSrcs, urls, meta });
  return aggregateSignals(signals.map((s, i) => ({ ...s, evidenceId: `ev${i}` })));
}

describe("detection rules", () => {
  it("has unique rule ids and valid categories", () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES) expect(r.patterns.length).toBeGreaterThan(0);
  });

  for (const c of DETECTION_CASES) {
    it(`labelled case: ${c.name}`, () => {
      const found = runCase(c);
      const byId = new Map(found.map((f) => [f.ruleId, f]));
      for (const exp of c.expectPresent) {
        const f = byId.get(exp.id);
        expect(f, `expected ${exp.id}`).toBeDefined();
        expect(RANK[f!.certainty as keyof typeof RANK], `${exp.id} certainty ${f!.certainty}`).toBeGreaterThanOrEqual(RANK[exp.min]);
        expect(f!.evidenceIds.length).toBeGreaterThan(0);
      }
      for (const id of c.expectAbsent) {
        const f = byId.get(id);
        expect(f && (f.certainty === "confirmed" || f.certainty === "inferred"), `${id} must not be detected (got ${f?.certainty})`).toBeFalsy();
      }
    });
  }

  it("applies implications with lower certainty than direct evidence", () => {
    const found = aggregateSignals([{ ruleId: "woocommerce", patternKey: "woocommerce#0", patternType: "html", strength: "decisive", location: "x", excerpt: "y", evidenceId: "e1" }]);
    const wp = found.find((f) => f.ruleId === "wordpress");
    expect(wp?.certainty).toBe("inferred");
    expect(wp?.method).toContain("implies");
  });

  it("weak-only signals never exceed 'possible'", () => {
    const found = aggregateSignals([{ ruleId: "directus", patternKey: "directus#0", patternType: "html", strength: "weak", location: "x", excerpt: "y", evidenceId: "e1" }]);
    expect(found[0].certainty).toBe("possible");
  });

  it("is deterministic", () => {
    const a = JSON.stringify(runCase(DETECTION_CASES[0]));
    const b = JSON.stringify(runCase(DETECTION_CASES[0]));
    expect(a).toBe(b);
  });
});

describe("misleading signals", () => {
  it("labels CMS asset paths served from another host as external", () => {
    const html = `<img src="https://cms.other-host.com/wp-content/uploads/2026/12/a.webp">`;
    const signals = matchSignals({ url: "https://site.example.com/", headers: {}, cookieNames: [], html, scriptSrcs: [], urls: [], meta: {} });
    const wp = signals.find((s) => s.ruleId === "wordpress");
    expect(wp?.externalHost).toBe("cms.other-host.com");
    const [f] = aggregateSignals(signals.map((s, i) => ({ ...s, evidenceId: `e${i}` }))).filter((x) => x.ruleId === "wordpress");
    expect(f.limitations).toMatch(/different host/);
    expect(f.externalHosts).toEqual(["cms.other-host.com"]);
    expect(f.certainty).toBe("possible"); // never confirms/infers the site's own platform
  });
  it("does not flag same-site asset paths as external", () => {
    const html = `<link rel="stylesheet" href="https://www.site.example.com/wp-content/themes/x/style.css">`;
    const s = matchSignals({ url: "https://site.example.com/", headers: {}, cookieNames: [], html, scriptSrcs: [], urls: [], meta: {} }).find((x) => x.ruleId === "wordpress");
    expect(s?.externalHost).toBeUndefined();
  });
});
