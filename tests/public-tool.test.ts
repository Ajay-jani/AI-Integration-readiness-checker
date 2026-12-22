import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { computeReadiness, READINESS_VERSION, type ReadinessInput } from "@/lib/scoring/readiness";
import { selectFeatureCards, type OpportunityRow } from "@/lib/report/feature-cards";
import { signSession, verifySession } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { GroqProvider, OpenRouterProvider } from "@/lib/llm/openrouter";
import { cooldownFor, runChain } from "@/lib/llm/chain";
import { pickFreeModels } from "@/lib/llm/openai-compatible";
import { InvalidModelOutputError, QuotaExceededError, TransientProviderError } from "@/lib/llm/types";
import { escapeHtml, renderAuditHtml } from "@/lib/report/audit-html";
import type { PublicReport } from "@/lib/report/public";
import { clientIp, hashIp } from "@/lib/security/rate-limit";
import { LeadInput } from "@/lib/leads/validation";

// ---------------------------------------------------------------- readiness score (plan §2, §5: fixed rules)
const shopify: ReadinessInput = {
  technologies: [
    { key: "shopify", label: "Shopify", category: "ecommerce", certainty: "confirmed", refs: ["E1"], integration: "the Shopify Admin & Storefront APIs" },
    { key: "google-tag-manager", label: "Google Tag Manager", category: "tag_manager", certainty: "confirmed", refs: ["E2"] },
    { key: "klaviyo", label: "Klaviyo", category: "marketing_automation", certainty: "inferred", refs: ["E3"] },
    { key: "ga4", label: "Google Analytics 4", category: "analytics", certainty: "confirmed", refs: ["E4"] },
  ],
  capabilities: [
    { key: "site_search", label: "Site search", certainty: "confirmed", refs: ["E5"] },
    { key: "checkout", label: "Checkout", certainty: "confirmed", refs: ["E6"] },
    { key: "product_catalog", label: "Product catalogue", certainty: "confirmed", refs: ["E7"] },
    { key: "structured_data", label: "Structured data", certainty: "confirmed", refs: ["E8"] },
    { key: "support_content", label: "Help content", certainty: "inferred", refs: ["E9"] },
  ],
  pages: [{ pageType: "home", clientRenderedShell: false }, { pageType: "product_detail", clientRenderedShell: false }],
  sitemap: { found: true, urlCount: 240, ref: "E10" },
  textChars: 12000,
};
const thin: ReadinessInput = {
  technologies: [],
  capabilities: [],
  pages: [{ pageType: "home", clientRenderedShell: true }],
  sitemap: { found: false, urlCount: 0 },
  textChars: 150,
};

describe("computeReadiness", () => {
  it("scores a well-connected Shopify store high and a thin unknown site low", () => {
    const hi = computeReadiness(shopify);
    const lo = computeReadiness(thin);
    expect(hi.version).toBe(READINESS_VERSION);
    expect(hi.score).toBeGreaterThanOrEqual(70);
    expect(hi.band).not.toBe("groundwork");
    expect(lo.score).toBeLessThan(40);
    expect(lo.band).toBe("groundwork");
  });

  it("is deterministic and the score equals the sum of its components", () => {
    const a = computeReadiness(shopify);
    const b = computeReadiness(structuredClone(shopify));
    expect(a).toEqual(b);
    expect(a.score).toBe(a.components.reduce((s, c) => s + c.points, 0));
    expect(a.components.map((c) => c.max).reduce((s, m) => s + m, 0)).toBe(100);
    for (const c of a.components) expect(c.points).toBeLessThanOrEqual(c.max);
  });

  it("ties points to evidence refs and builds the four signal groups", () => {
    const r = computeReadiness(shopify);
    expect(r.components.find((c) => c.key === "platform_api")?.refs).toContain("E1");
    expect(r.signals.map((g) => g.key)).toEqual(["platform", "chat_support", "search_forms", "structured_data"]);
    const platform = r.signals.find((g) => g.key === "platform")!;
    expect(platform.items.some((i) => i.label === "Shopify" && i.status === "found")).toBe(true);
  });

  it("never invents a platform for an unknown site", () => {
    const r = computeReadiness(thin);
    const platform = r.signals.find((g) => g.key === "platform")!;
    expect(platform.items.every((i) => i.status === "not_found" || i.certainty !== "confirmed")).toBe(true);
  });
});

// ---------------------------------------------------------------- feature cards (plan §2: 3–4 cards, quick first)
const row = (id: string, over: Partial<OpportunityRow> & { effort?: string; connection?: string | null; categoryId?: string } = {}): OpportunityRow => ({
  id,
  categoryId: over.categoryId ?? "support_automation",
  title: `Idea ${id}`,
  feasibility: over.feasibility ?? "ready",
  priorityScore: over.priorityScore ?? 50,
  evidenceRefs: over.evidenceRefs ?? ["E1"],
  grounding: over.grounding ?? { method: "local-analyst@1.0.0" },
  data: {
    proposedCapability: "Does a thing",
    integrationPoint: "Plugs into the helpdesk API",
    expectedBenefit: "Saves time",
    connection: over.connection === undefined ? "api" : over.connection,
    assessment: { implementationEffort: { rating: over.effort ?? "medium" } },
  },
});

describe("selectFeatureCards", () => {
  const ev = new Map([["E1", "Contact our support team 24/7"]]);

  it("returns at most four cards with quick plug-ins first", () => {
    const rows = [row("a", { effort: "large" }), row("b", { effort: "small" }), row("c"), row("d"), row("e", { effort: "small" }), row("f")];
    const cards = selectFeatureCards(rows, ev, null);
    expect(cards).toHaveLength(4);
    expect(cards[0].effort).toBe("small");
    expect(cards[1].effort).toBe("small");
    expect(cards.map((c) => c.id)).not.toContain("a");
  });

  it("drops ideas without a connection method, without evidence, or not recommended (plan §5)", () => {
    const rows = [row("x", { connection: null }), row("y", { evidenceRefs: [] }), row("z", { feasibility: "not_recommended" }), row("ok")];
    expect(selectFeatureCards(rows, ev, null).map((c) => c.id)).toEqual(["ok"]);
  });

  it("labels the source and ranks the visitor's objective first among equals", () => {
    const rows = [row("rules"), row("ai", { categoryId: "search", grounding: { method: "llm" } })];
    const cards = selectFeatureCards(rows, ev, "smarter_search");
    expect(cards[0].id).toBe("ai");
    expect(cards[0].matchesObjective).toBe(true);
    expect(cards[0].source).toBe("ai");
    expect(cards[1].source).toBe("rules");
    expect(cards[1].basedOn[0].text).toContain("support team");
  });

  it("does not repeat the same evidence quote", () => {
    const ev2 = new Map([["E1", "Same form"], ["E2", "Same form"], ["E3", "Other text"]]);
    const [card] = selectFeatureCards([row("a", { evidenceRefs: ["E1", "E2", "E3"] })], ev2, null);
    expect(card.basedOn.map((b) => b.text)).toEqual(["Same form", "Other text"]);
  });
});

// ---------------------------------------------------------------- admin session + passwords
describe("admin session", () => {
  const secret = "x".repeat(40);
  it("verifies a valid token and rejects tampering, wrong secret and expiry", async () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    const t = await signSession({ sub: "id1", username: "asha", exp }, secret);
    expect((await verifySession(t, secret))?.sub).toBe("id1");
    expect(await verifySession(t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA"), secret)).toBeNull();
    expect(await verifySession(t, "y".repeat(40))).toBeNull();
    expect(await verifySession(t, secret, (exp + 1) * 1000)).toBeNull();
    expect(await verifySession(undefined, secret)).toBeNull();
    expect(await verifySession("garbage", secret)).toBeNull();
  });
});

describe("password hashing", () => {
  it("verifies the right password only, with a random salt", async () => {
    const h1 = await hashPassword("correct horse battery");
    const h2 = await hashPassword("correct horse battery");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h1)).toBe(true);
    expect(await verifyPassword("wrong", h1)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });
});

// ---------------------------------------------------------------- OpenRouter adapter (mocked network)
describe("OpenRouterProvider", () => {
  const schema = z.object({ ok: z.boolean() });
  const req = { promptId: "test", promptVersion: "1", system: "s", user: "u", schema };
  const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

  it("sends a strict JSON schema and validates the reply", async () => {
    const f = reply(200, { choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 2 } });
    const p = new OpenRouterProvider("[API_KEY]", "anthropic/claude-haiku-5.5", f as unknown as typeof fetch);
    const r = await p.generateStructured(req, new AbortController().signal);
    expect(r.data).toEqual({ ok: true });
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.response_format.json_schema.strict).toBe(true);
    expect(p.trainsOnInputs).toBe(true); // confidential documents are never sent to it
  });

  it("maps rate limits to retryable errors and bad output to validation errors", async () => {
    await expect(new OpenRouterProvider("k", "m", reply(429, {}) as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(TransientProviderError);
    const bad = reply(200, { choices: [{ message: { content: '{"ok":"yes"}' } }] });
    await expect(new OpenRouterProvider("k", "m", bad as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(InvalidModelOutputError);
    const cut = reply(200, { choices: [{ message: { content: "{" }, finish_reason: "length" }] });
    await expect(new OpenRouterProvider("k", "m", cut as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(InvalidModelOutputError);
  });
});

// ---------------------------------------------------------------- free-tier provider chain
describe("free AI provider chain", () => {
  const schema = z.object({ ok: z.boolean() });
  const req = { promptId: "test", promptVersion: "1", system: "s", user: "u", schema };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fake = (id: string, impl: () => Promise<string>) => ({ id, model: id, trainsOnInputs: false, generateStructured: impl }) as never;

  it("tries the next provider when one fails, and skips a provider that ran out of quota", async () => {
    const cd = new Map<string, number>();
    let t = 1_000;
    const now = () => t;
    const entries = [
      { key: "gemini", provider: fake("gemini", async () => Promise.reject(new QuotaExceededError("429 daily quota"))) },
      { key: "openrouter", provider: fake("openrouter", async () => Promise.reject(new Error("openrouter returned non-JSON"))) },
      { key: "groq", provider: fake("groq", async () => "groq-answer") },
    ];
    const r1 = await runChain(entries, (p) => (p as unknown as { generateStructured: () => Promise<string> }).generateStructured(), { cd, now });
    expect(r1.ok && r1.value).toBe("groq-answer");
    expect(r1.ok && r1.entry.key).toBe("groq");
    expect(cd.get("gemini")).toBe(1_000 + 60 * 60_000); // quota: skip for an hour
    expect(cd.has("openrouter")).toBe(false); // bad output: still available next time
    t += 5 * 60_000;
    const r2 = await runChain(entries, (p) => (p as unknown as { generateStructured: () => Promise<string> }).generateStructured(), { cd, now });
    expect(r2.notes[0]).toMatch(/gemini skipped/);
  });

  it("reports failure (so the rule-based analyst answers) when every provider fails or time is short", async () => {
    const bad = [{ key: "a", provider: fake("a", async () => Promise.reject(new TransientProviderError("429 rate"))) }];
    const r = await runChain(bad, (p) => (p as unknown as { generateStructured: () => Promise<string> }).generateStructured(), { cd: new Map() });
    expect(r.ok).toBe(false);
    const short = await runChain([{ key: "b", provider: fake("b", async () => "x") }], async () => "x", { cd: new Map(), timeLeftMs: () => 10_000 });
    expect(short.ok).toBe(false);
    expect(cooldownFor(new Error("groq 401: invalid api key"))).toBe(30 * 60_000);
  });

  it("asks a busy strong model again before settling for a weaker one, but not when time is short", async () => {
    let tries = 0;
    const entries = [
      { key: "strong", strong: true, provider: fake("strong", async () => (++tries < 2 ? Promise.reject(new TransientProviderError("Gemini 503: high demand")) : "good answer")) },
      { key: "lite", provider: fake("lite", async () => "weaker answer") },
    ];
    const call = (p: unknown) => (p as { generateStructured: () => Promise<string> }).generateStructured();
    const sleep = vi.fn(async () => {});
    const r = await runChain(entries, call, { cd: new Map(), retry: { whileLeftMs: 100_000 }, timeLeftMs: () => 200_000, sleep });
    expect(r.ok && r.value).toBe("good answer");
    expect(sleep).toHaveBeenCalledTimes(1);
    tries = 0;
    const late = await runChain(entries, call, { cd: new Map(), retry: { whileLeftMs: 100_000 }, timeLeftMs: () => 90_000, sleep });
    expect(late.ok && late.value).toBe("weaker answer");
    tries = -99; // never recovers: still ends, on the weaker model
    const down = await runChain(entries, call, { cd: new Map(), retry: { whileLeftMs: 100_000 }, timeLeftMs: () => 200_000, sleep });
    expect(down.ok && down.value).toBe("weaker answer");
    expect(tries).toBe(-96);
  });

  it("splits daily quota from short rate limits on OpenAI-compatible APIs", async () => {
    const quota = vi.fn(async () => json(429, { error: { message: "Rate limit exceeded: free-models-per-day" } }));
    await expect(new GroqProvider("k", "m", quota as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(QuotaExceededError);
    const burst = vi.fn(async () => json(429, { error: { message: "slow down" } }));
    await expect(new GroqProvider("k", "m", burst as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(TransientProviderError);
  });

  it("falls back to JSON mode when a free model does not support strict schemas, and strips code fences", async () => {
    const f = vi
      .fn()
      .mockImplementationOnce(async () => json(400, { error: { message: "response_format json_schema is not supported by this model" } }))
      .mockImplementationOnce(async () => json(200, { choices: [{ message: { content: '```json\n{"ok":true}\n```' }, finish_reason: "stop" }] }));
    const p = new GroqProvider("k", "openai/gpt-oss-120b", f as unknown as typeof fetch);
    expect((await p.generateStructured(req, new AbortController().signal)).data).toEqual({ ok: true });
    const second = JSON.parse((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(second.response_format).toEqual({ type: "json_object" });
    expect(second.messages[0].content).toMatch(/JSON Schema/);
    expect(second.reasoning_effort).toBe("low");
  });

  it("moves to the next free model when one is rate-limited upstream, but stops on the daily free quota", async () => {
    const f = vi
      .fn()
      .mockImplementationOnce(async () => json(429, { error: { message: "m1:free is temporarily rate-limited upstream" } }))
      .mockImplementationOnce(async () => json(200, { choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }] }));
    const p = new OpenRouterProvider("k", ["m1:free", "m2:free"], f as unknown as typeof fetch);
    expect((await p.generateStructured(req, new AbortController().signal)).data).toEqual({ ok: true });
    expect(JSON.parse((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string).model).toBe("m2:free");
    const q = vi.fn(async () => json(429, { error: { message: "Rate limit exceeded: free-models-per-day" } }));
    await expect(new OpenRouterProvider("k", ["m1:free", "m2:free"], q as unknown as typeof fetch).generateStructured(req, new AbortController().signal)).rejects.toBeInstanceOf(QuotaExceededError);
    expect(q).toHaveBeenCalledTimes(1);
  });

  it("picks free OpenRouter models with large context, structured output first", () => {
    const ids = pickFreeModels([
      { id: "paid/model", context_length: 200_000, pricing: { prompt: "0.000001", completion: "0.000002" } },
      { id: "small/free:free", context_length: 8_000, pricing: { prompt: "0", completion: "0" } },
      { id: "a/plain:free", context_length: 128_000, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["response_format"] },
      { id: "x/no-json:free", context_length: 128_000, pricing: { prompt: "0", completion: "0" }, supported_parameters: [] },
      { id: "liquid/lfm-3-1.7b:free", context_length: 262_000, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["structured_outputs", "response_format"] },
      { id: "~b/latest:free", context_length: 262_000, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["structured_outputs", "response_format"] },
      { id: "b/structured:free", context_length: 64_000, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["structured_outputs", "response_format"] },
    ]);
    expect(ids).toEqual(["b/structured:free", "a/plain:free"]);
  });
});

// ---------------------------------------------------------------- audit document escaping (website text is untrusted)
describe("renderAuditHtml", () => {
  it("escapes every value that comes from the scanned site", () => {
    const evil = `<script>alert(1)</script><img src=x onerror=alert(2)>`;
    const r: PublicReport = {
      id: "00000000-0000-0000-0000-000000000000",
      url: "https://evil.example/",
      host: "evil.example",
      status: "completed",
      error: null,
      createdAt: new Date(),
      completedAt: new Date(),
      businessName: evil,
      objectiveLabel: null,
      businessType: null,
      pagesAnalysed: 3,
      readiness: computeReadiness(thin),
      cardCount: 1,
      unlocked: true,
      lead: null,
      cards: [
        {
          id: "c1",
          title: evil,
          category: "x",
          whatItDoes: evil,
          howItPlugsIn: evil,
          connection: "embed",
          connectionLabel: "Embeddable component",
          businessValue: evil,
          effort: "small",
          effortLabel: "Quick plug-in",
          feasibility: "ready",
          matchesObjective: false,
          basedOn: [{ ref: "E1", text: evil }],
          source: "rules",
        },
      ],
    };
    const html = renderAuditHtml(r);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>"); // no auto-print script unless asked for
    expect(escapeHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });
});

// ---------------------------------------------------------------- rate limiting + lead validation
describe("rate limit helpers", () => {
  it("takes the first forwarded address and hashes it with a secret", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(clientIp(h)).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    const a = hashIp("203.0.113.7", "s1");
    expect(a).toHaveLength(40);
    expect(a).toBe(hashIp("203.0.113.7", "s1"));
    expect(a).not.toBe(hashIp("203.0.113.7", "s2"));
    expect(a).not.toContain("203.0.113.7");
  });
});

describe("LeadInput", () => {
  it("requires a name, a valid email and explicit consent", () => {
    expect(LeadInput.safeParse({ name: "Asha", email: "Asha@Example.com ", consent: "on" }).success).toBe(true);
    expect(LeadInput.safeParse({ name: "Asha", email: "asha@example.com" }).success).toBe(false);
    expect(LeadInput.safeParse({ name: "A", email: "asha@example.com", consent: "on" }).success).toBe(false);
    expect(LeadInput.safeParse({ name: "Asha", email: "not-an-email", consent: "on" }).success).toBe(false);
    expect(LeadInput.safeParse({ name: "Asha", email: "asha@example.com", consent: "on", company_website: "spam" }).success).toBe(false);
    const ok = LeadInput.parse({ name: " Asha ", email: " Asha@Example.com", consent: "on" });
    expect(ok.email).toBe("asha@example.com");
    expect(ok.name).toBe("Asha");
  });
});

// ---------------------------------------------------------------- PDF without a browser (Vercel free tier)
describe("renderAuditPdfLite", () => {
  it("builds a valid multi-section PDF and survives text the standard font cannot draw", async () => {
    const { renderAuditPdfLite } = await import("@/lib/report/pdf-lite");
    const { PDFDocument } = await import("pdf-lib");
    const card = {
      id: "c1",
      title: "Skin-type & routine shopping assistant → “quiz” ✓ 日本語 😀",
      category: "assistant",
      whatItDoes: "Asks a few questions and recommends products. ".repeat(12),
      howItPlugsIn: "Embeddable widget on the Shopify theme; reads products through the Storefront API.",
      connection: "embed" as const,
      connectionLabel: "Embeddable component",
      businessValue: "Higher conversion and fewer returns.",
      effort: "small" as const,
      effortLabel: "Quick plug-in",
      feasibility: "ready",
      matchesObjective: true,
      basedOn: [{ ref: "E1", text: "Find your routine - https://example.com/a-very-long-url-without-spaces-that-must-be-cut-somewhere-sensible" }],
      source: "rules" as const,
    };
    const report: PublicReport = {
      id: "00000000-0000-0000-0000-000000000000",
      url: "https://shop.example/",
      host: "shop.example",
      status: "completed",
      error: null,
      createdAt: new Date(),
      completedAt: new Date(),
      businessName: "Glow Skincare",
      objectiveLabel: "Better product discovery",
      businessType: null,
      pagesAnalysed: 12,
      readiness: computeReadiness(shopify),
      cardCount: 4,
      unlocked: true,
      lead: null,
      cards: [card, { ...card, id: "c2" }, { ...card, id: "c3" }, { ...card, id: "c4", source: "ai" as const }],
    };
    const buf = await renderAuditPdfLite(report, { reportUrl: "https://tool.example/scan/x" });
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(buf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(doc.getTitle()).toContain("shop.example");
  });
});

// ---------------------------------------------------------------- over-long model output is trimmed, not rejected
describe("clipToSchema", () => {
  it("trims strings and lists to the schema limits so a good answer is not thrown away", async () => {
    const { clipToSchema } = await import("@/lib/llm/clip");
    const schema = z.object({ why: z.string().max(20), tags: z.array(z.string().max(5)).max(2), name: z.string().max(10).nullable() });
    const raw = { why: "This rationale is much longer than allowed", tags: ["alpha-long", "b", "c"], name: null };
    const out = schema.parse(clipToSchema(raw, z.toJSONSchema(schema)));
    expect(out.why.length).toBeLessThanOrEqual(20);
    expect(out.why.endsWith("…")).toBe(true);
    expect(out.tags).toEqual(["alph…", "b"]);
    expect(out.name).toBeNull();
  });
});

// ---------------------------------------------------------------- plain-language reasons on feature cards
describe("friendlyEvidence / pageName", () => {
  it("turns evidence into plain reasons, never raw page text, and skips confidential items", async () => {
    const { friendlyEvidence, pageName } = await import("@/lib/report/public");
    expect(pageName("https://site.example/")).toBe("Your home page");
    expect(pageName("https://site.example/plan-your-visit/")).toBe("Your Plan your visit page");
    expect(pageName("https://site.example/blog/123")).toBe("A page on your site");
    const m = friendlyEvidence(
      [
        { id: "a", ref: "E1", kind: "script_src", pageId: "p1", confidential: false },
        { id: "b", ref: "E2", kind: "text_excerpt", pageId: "p2", confidential: false },
        { id: "c", ref: "E3", kind: "document_excerpt", pageId: null, confidential: true },
        { id: "d", ref: "E4", kind: "sitemap", pageId: null, confidential: false },
      ],
      [{ evidenceId: "a", label: "Contact Form 7" }],
      new Map([["p1", "https://site.example/contact/"], ["p2", "https://site.example/experiences"]]),
    );
    expect(m.get("E1")).toBe("We found: Contact Form 7"); // a detected signal beats the page name
    expect(m.get("E2")).toBe("Your Experiences page");
    expect(m.has("E3")).toBe(false);
    expect(m.get("E4")).toMatch(/sitemap/);
  });

  it("explains every score part in plain words", async () => {
    const { scoreSentence, scoreLevel } = await import("@/lib/report/plain");
    for (const c of computeReadiness(shopify).components) {
      const s = scoreSentence(c);
      expect(s).not.toMatch(/\b(API|webhook|REST|wp-json|schema\.org)\b/i);
    }
    expect(scoreLevel(30, 30).word).toBe("Strong");
    expect(scoreLevel(0, 20).word).toBe("Not found");
  });
});

describe("score colour scale (PageSpeed-style)", () => {
  it("uses red below 50, orange 50–79, green 80–89 and deep green from 90", async () => {
    const { scoreScale, scoreLevel } = await import("@/lib/report/plain");
    expect([0, 49, 50, 79, 80, 89, 90, 100].map((n) => scoreScale(n).key)).toEqual(["low", "low", "moderate", "moderate", "good", "good", "very_good", "very_good"]);
    expect(scoreLevel(14, 30)).toMatchObject({ word: "Low", tone: "error", key: "partial" }); // 47%: red bar, honest sentence
    expect(scoreLevel(12, 20)).toMatchObject({ word: "Partly there", tone: "warning" });
  });
});

describe("score colour", () => {
  it("uses 20 colours, pure red below 30, then greener at every step, with readable text", async () => {
    const { scoreColor } = await import("@/lib/report/plain");
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const hue = (hex: string) => {
      const [r, g, b] = rgb(hex);
      return (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
    };
    const lum = (hex: string) => {
      const [r, g, b] = rgb(hex).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const all = Array.from({ length: 101 }, (_, n) => scoreColor(n));
    const strokes = [...new Set(all.map((c) => c.stroke))];
    expect(strokes).toHaveLength(20);
    for (let n = 0; n < 30; n++) expect(all[n].stroke).toBe("#ff0000");
    expect(all[30].stroke).not.toBe("#ff0000");
    for (let i = 1; i < strokes.length; i++) expect(hue(strokes[i])).toBeGreaterThan(hue(strokes[i - 1]));
    // middle scores are yellow-green; true green starts at exactly 90
    expect(hue(all[66].stroke)).toBeGreaterThan(75);
    expect(hue(all[66].stroke)).toBeLessThan(85);
    expect(hue(all[89].stroke)).toBeLessThan(110);
    expect(hue(all[90].stroke)).toBeGreaterThan(130);
    // text is never olive (a dark yellow)
    for (const c of all) expect(hue(c.text) < 35 || hue(c.text) > 80).toBe(true);
    // ring, big number and heading share `stroke`: readable as large text (3:1) on the cream card, and never olive
    for (const c of all) expect((lum("#fff3d6") + 0.05) / (lum(c.stroke) + 0.05)).toBeGreaterThanOrEqual(3);
    for (const c of all) expect(hue(c.stroke) < 35 || hue(c.stroke) > 75).toBe(true);
    // small text: WCAG AA against the cream card background
    for (const c of all) expect((lum("#fff3d6") + 0.05) / (lum(c.text) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("strongestFirst", () => {
  it("orders score parts by share of points, not raw points, without changing the input", async () => {
    const { strongestFirst } = await import("@/lib/report/plain");
    const parts = [{ points: 18, max: 30 }, { points: 4, max: 20 }, { points: 3, max: 15 }, { points: 19, max: 20 }, { points: 5, max: 15 }];
    expect(strongestFirst(parts).map((p) => p.points)).toEqual([19, 18, 5, 4, 3]);
    expect(parts[0].points).toBe(18);
  });
});

describe("sameSecret", () => {
  it("matches only identical strings, whatever their length", async () => {
    const { sameSecret } = await import("@/lib/auth/password");
    expect(sameSecret("abc-123-xyz", "abc-123-xyz")).toBe(true);
    expect(sameSecret("abc-123-xyz", "abc-123-xyZ")).toBe(false);
    expect(sameSecret("short", "a-much-longer-secret")).toBe(false);
  });
});
