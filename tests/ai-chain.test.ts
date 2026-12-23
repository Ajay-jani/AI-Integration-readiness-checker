import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { cooldownFor, runChain, type Attempt, type ChainEntry } from "@/lib/llm/chain";
import { getProviderChain } from "@/lib/llm";
import { AnthropicProvider } from "@/lib/llm/anthropic";
import { GeminiProvider } from "@/lib/llm/gemini";
import { GroqProvider } from "@/lib/llm/openrouter";
import { slimSchema } from "@/lib/llm/slim-schema";
import { InvalidModelOutputError, QuotaExceededError, TransientProviderError } from "@/lib/llm/types";
import { mergeIdeas, type CheckedIdeas } from "@/lib/intel/merge";
import { plainIdea, plainWords } from "@/lib/intel/plain-words";
import { pickWithinBudget } from "@/lib/intel/evidence-budget";
import { OpportunitiesSchema } from "@/lib/intel/schemas";
import { resetEnvCache } from "@/lib/config/env";

type Reply = (a: Attempt) => Promise<string>;
const model = (key: string, reply: Reply, strong = false): ChainEntry => ({ key, strong, provider: { id: key.split(":")[0], model: key, trainsOnInputs: false, reply } as never });
const call = (p: unknown, a: Attempt) => (p as { reply: Reply }).reply(a);
const after = (ms: number, value: string | Error): Reply => ({ signal }) =>
  new Promise((ok, no) => {
    const t = setTimeout(() => (value instanceof Error ? no(value) : ok(value)), ms);
    signal.addEventListener("abort", () => (clearTimeout(t), no(new Error("aborted"))));
  });
const busy = new TransientProviderError("Gemini 503: high demand");

describe("AI models backing each other up", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const run = async (entries: ChainEntry[], opts: Parameters<typeof runChain>[2] = {}) => {
    const started = Date.now();
    let took = 0;
    const p = runChain(entries, call, { cd: new Map(), ...opts }).then((r) => ((took = Date.now() - started), r));
    await vi.advanceTimersByTimeAsync(400_000);
    const r = await p;
    return { r, took, got: r.ok ? r.answers.map((a) => a.value) : [] };
  };

  it("starts the next model beside a slow one instead of waiting for its timeout", async () => {
    const { got, took } = await run([model("gemini:a", after(60_000, new Error("timeout")), true), model("gemini:b", after(10_000, "b"), true)], { hedgeMs: 20_000 });
    expect(got).toEqual(["b"]);
    expect(took).toBeLessThan(32_000); // 20 s + 10 s, not 60 s + 10 s
  });

  it("cancels the others when a strong model has answered", async () => {
    let cancelled = false;
    const slow: Reply = ({ signal }) => new Promise((_, no) => signal.addEventListener("abort", () => ((cancelled = true), no(new Error("aborted")))));
    const cd = new Map<string, number>();
    const { got } = await run([model("gemini:slow", slow, true), model("gemini:b", after(1_000, "b"), true)], { hedgeMs: 5_000, cd });
    expect(got).toEqual(["b"]);
    expect(cancelled).toBe(true);
    expect(cd.size).toBe(0); // being cancelled is not a fault
  });

  it("prefers a strong answer that arrives shortly after a lighter one", async () => {
    const { got } = await run([model("gemini:strong", after(40_000, "strong"), true), model("groq:x", after(3_000, "light"))], { hedgeMs: 20_000, graceMs: 25_000 });
    expect(got).toEqual(["strong"]);
  });

  it("returns two lighter answers to combine when no strong model is free", async () => {
    const quota = new QuotaExceededError("used up");
    const { got, took } = await run([model("gemini:s", after(300, quota), true), model("groq:x", after(4_000, "x")), model("gemini:lite", after(6_000, "y")), model("openrouter:z", after(1_000, "z"))], { enough: 2 });
    expect(got).toEqual(["x", "y"]);
    expect(took).toBeLessThan(8_000); // both at the same time
  });

  it("does not wait long for a second lighter answer when the other models hang", async () => {
    const hang: Reply = () => new Promise(() => {});
    const { got, took } = await run([model("groq:x", after(4_000, "x")), model("gemini:a", hang, true), model("gemini:lite", hang)], { enough: 2, settleMs: 45_000 });
    expect(got).toEqual(["x"]);
    expect(took).toBeLessThan(52_000);
  });

  it("asks a busy strong model again with a smaller request", async () => {
    const seen: boolean[] = [];
    const reply: Reply = async ({ compact }) => {
      seen.push(compact);
      if (seen.length < 2) throw busy;
      return "strong";
    };
    const { got } = await run([model("gemini:s", reply, true), model("groq:x", after(2_000, "light"))]);
    expect(got).toEqual(["strong"]);
    expect(seen).toEqual([false, true]);
  });

  it("tries once more when a service says how many seconds to wait", async () => {
    const fn = vi.fn<Reply>().mockRejectedValueOnce(new TransientProviderError("groq 429: tokens per minute", 18_000)).mockResolvedValue("x");
    const { got, took } = await run([model("groq:x", fn)]);
    expect(got).toEqual(["x"]);
    expect(took).toBeGreaterThanOrEqual(18_000);
    const always = vi.fn<Reply>().mockRejectedValue(new TransientProviderError("groq 429: tokens per minute", 18_000));
    expect((await run([model("groq:x", always)])).r.ok).toBe(false);
    expect(always).toHaveBeenCalledTimes(2);
  });

  it("ends without an answer when every model fails, so the rule-based analyst takes over", async () => {
    const { r, took } = await run([model("gemini:s", after(100, busy), true), model("groq:x", after(100, new InvalidModelOutputError("bad")))]);
    expect(r.ok).toBe(false);
    expect(r.notes.length).toBeGreaterThan(1);
    expect(took).toBeLessThan(40_000);
  });

  it("never runs past its time budget and starts nothing when time is short", async () => {
    const never: Reply = () => new Promise(() => {});
    const { r, took } = await run([model("gemini:s", never, true)], { budgetMs: 50_000 });
    expect(r.ok).toBe(false);
    expect(took).toBeLessThan(52_500);
    const fn = vi.fn(async () => "x");
    expect((await run([model("gemini:s", fn, true)], { budgetMs: 5_000 })).r.ok).toBe(false);
    expect(fn).not.toHaveBeenCalled();
  });

  it("skips a model that is out of quota until it resets, and a slow one for the rest of the scan", async () => {
    const cd = new Map<string, number>();
    const fn = vi.fn(after(100, new QuotaExceededError("used up", 7_200_000)));
    const entries = [model("gemini:s", fn, true), model("groq:x", after(100, "x"))];
    await run(entries, { cd });
    await run(entries, { cd });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(cooldownFor(new QuotaExceededError("used up", 77_000_000))).toBe(6 * 3_600_000);
    expect(cooldownFor(new QuotaExceededError("used up"))).toBe(3_600_000);
    expect(cooldownFor(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toBe(180_000);
    expect(cooldownFor(new Error("This operation was aborted"))).toBe(180_000); // Gemini's wording for a timeout
    expect(cooldownFor(new Error("groq 401: invalid api key"))).toBe(1_800_000);
  });
});

describe("dividing the work between the keys", () => {
  const keys = ["GEMINI_API_KEY", "OPENROUTER_API_KEY", "GROQ_API_KEY", "ANTHROPIC_API_KEY", "LLM_PROVIDER", "LLM_CHAIN"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const set = (v: Record<string, string>) => {
    keys.forEach((k) => delete process.env[k]);
    Object.assign(process.env, v);
    resetEnvCache();
  };
  afterEach(() => set(Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)) as Record<string, string>));
  const free = { GEMINI_API_KEY: "k", OPENROUTER_API_KEY: "k", GROQ_API_KEY: "k" };

  it("keeps the best model for the ideas and lets light models read the business", () => {
    set(free);
    const ideas = getProviderChain("opportunities");
    const business = getProviderChain("business");
    expect(ideas[0].key).toBe("gemini:gemini-4-hydrogen");
    expect(business[0].key).toMatch(/lite/);
    expect(business.at(-1)!.key).toBe("gemini:gemini-4-hydrogen");
    for (const c of [ideas, business]) expect(new Set(c.map((x) => x.provider.id))).toEqual(new Set(["gemini", "groq", "openrouter"]));
    expect(new Set(ideas.map((x) => x.key)).size).toBe(ideas.length);
  });

  it("puts Claude first in every step once its key is set, and leaves it out while the key is empty", () => {
    set({ ...free, ANTHROPIC_API_KEY: "" });
    expect(getProviderChain().some((c) => c.provider.id === "anthropic")).toBe(false);
    set({ ...free, ANTHROPIC_API_KEY: "placeholder" });
    for (const stage of ["business", "opportunities"] as const) expect(getProviderChain(stage)[0]).toMatchObject({ key: "anthropic:claude-opus-5-6", strong: true });
    set({ ANTHROPIC_API_KEY: "placeholder" });
    expect(getProviderChain()).toHaveLength(1);
  });

  it("has no models without keys, and follows a custom order exactly", () => {
    set({});
    expect(getProviderChain()).toEqual([]);
    set({ ...free, LLM_CHAIN: "groq,gemini" });
    expect(getProviderChain("business").map((c) => c.provider.id)).toEqual(["groq", "gemini"]);
  });
});

describe("provider adapters", () => {
  const schema = z.object({ title: z.string().max(10), tags: z.array(z.string()).max(2) });
  const req = { promptId: "t", promptVersion: "1", system: "s", user: "u", schema };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const signal = new AbortController().signal;
  afterEach(() => void vi.unstubAllGlobals());

  it("sends models the structure without length limits, and applies the limits to the answer", async () => {
    const text = JSON.stringify(slimSchema(z.toJSONSchema(OpportunitiesSchema)));
    for (const k of ["maxLength", "maxItems", "minItems", "pattern"]) expect(text).not.toContain(`"${k}"`);
    expect(text).toContain('"enum"');
    const f = vi.fn<typeof fetch>(async () => json(200, { choices: [{ message: { content: '{"title":"far too long title","tags":["a","b","c"]}' } }] }));
    const r = await new GroqProvider("k", "openai/gpt-oss-120b", f).generateStructured(req, signal);
    expect(r.data.title.length).toBeLessThanOrEqual(10);
    expect(r.data.tags).toEqual(["a", "b"]);
    expect(String(f.mock.calls[0][1]?.body)).not.toContain("maxLength");
  });

  it("asks again when Groq reports an answer outside the schema", async () => {
    const f = vi.fn(async () => json(400, { error: { message: "Generated JSON does not match the expected schema. Please adjust your prompt." } }));
    await expect(new GroqProvider("k", "m", f).generateStructured(req, signal)).rejects.toBeInstanceOf(InvalidModelOutputError);
  });

  it("tells Gemini's per-minute limit from its daily quota and asks for low thinking", async () => {
    const limit = (id: string, delay: string) =>
      vi.fn<typeof fetch>(async () => json(429, { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota", details: [{ violations: [{ quotaId: id }] }, { retryDelay: delay }] } }));
    const p = new GeminiProvider("k", "gemini-4-hydrogen", true);
    const day = limit("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "7200s");
    vi.stubGlobal("fetch", day);
    const e1 = await p.generateStructured(req, signal).catch((e) => e);
    expect(e1).toBeInstanceOf(QuotaExceededError);
    expect(e1.retryAfterMs).toBe(7_200_000);
    expect(String(day.mock.calls[0][1]?.body).toLowerCase()).toContain('"thinkinglevel":"low"');
    vi.stubGlobal("fetch", limit("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "31s"));
    const e2 = await p.generateStructured(req, signal).catch((e) => e);
    expect(e2).toBeInstanceOf(TransientProviderError);
    expect(e2.retryAfterMs).toBe(31_000);
  });

  const claude = (stop_reason: string, text: string) =>
    vi.fn<typeof fetch>(async () => json(200, { id: "msg", type: "message", role: "assistant", model: "claude-opus-5-6", content: text ? [{ type: "text", text }] : [], stop_reason, usage: { input_tokens: 5, output_tokens: 7 } }));

  it("works with Claude as soon as there is a key (simulated reply)", async () => {
    const f = claude("end_turn", '{"title":"Hello","tags":["a"]}');
    const r = await new AnthropicProvider("placeholder", "claude-opus-5-6", f).generateStructured(req, signal);
    expect(r).toEqual({ data: { title: "Hello", tags: ["a"] }, inputTokens: 5, outputTokens: 7 });
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body.model).toBe("claude-opus-5-6");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body).not.toHaveProperty("temperature"); // current Claude models reject it
  });

  it("treats a refused, cut-off or off-schema Claude reply as unusable, so the next model runs", async () => {
    for (const [stop, text] of [["refusal", ""], ["schema_enforcement_failed", '{"title":1}'], ["max_tokens", '{"title":"He']])
      await expect(new AnthropicProvider("placeholder", "claude-opus-5-6", claude(stop, text)).generateStructured(req, signal)).rejects.toBeInstanceOf(InvalidModelOutputError);
  });
});

describe("plain words", () => {
  it("replaces technical words in the text a business owner reads, and nothing else", () => {
    const op = { title: "AI-assisted triage of support requests", proposedCapability: "A chatbot that triages messages.", expectedBenefit: "Leads to faster replies.", howItWorks: "Webhook triage" };
    expect(plainIdea(op)).toEqual({ title: "AI-assisted sorting of support requests", proposedCapability: "A chat assistant that sorts messages.", expectedBenefit: "Leads to faster replies.", howItWorks: "Webhook triage" });
    expect(plainWords("A semantic search box that understands natural language queries")).toBe("A smart search box that understands everyday questions");
  });
});

describe("combining lighter answers", () => {
  const idea = (categoryId: string, title: string, refs: number, support = 0.5) => ({ op: { categoryId, title } as never, validRefs: Array.from({ length: refs }, (_, i) => `E${i}`), support, weak: support < 0.2 });
  const answer = (by: string, ideas: CheckedIdeas["ideas"], rejected: string[] = []): CheckedIdeas => ({ by, ideas, output: { opportunities: [], notRecommended: rejected.map((categoryId) => ({ categoryId, reason: "r" })), aiIntegrationAdvisable: true, overallRationale: "" } as never });

  it("puts ideas both models suggest first, one per category, at most four", () => {
    const { picked, notRecommended } = mergeIdeas([
      answer("a", [idea("search", "Search A", 3), idea("assistant", "Assistant A", 1), idea("forecasting", "Forecast", 6, 0.9)], ["generative_content", "personalisation"]),
      answer("b", [idea("assistant", "Assistant B", 5, 0.8), idea("generative_content", "Drafts", 2), idea("workflow_automation", "Weak", 1, 0.1)]),
    ]);
    expect(picked.map((p) => p.op.title)).toEqual(["Assistant B", "Forecast", "Search A", "Drafts"]);
    expect(picked[0].by).toBe("b");
    expect(notRecommended.map((n) => n.categoryId)).toEqual(["personalisation"]);
  });

  it("shows every page in a small request instead of only the first", () => {
    const items = ["home", "home", "home", "about", "pricing"].map((group, i) => ({ item: `${group}${i}`, group, size: 10 }));
    expect(pickWithinBudget(items, 100)).toHaveLength(5);
    expect(pickWithinBudget(items, 35)).toEqual(["home0", "about3", "pricing4"]);
  });
});
