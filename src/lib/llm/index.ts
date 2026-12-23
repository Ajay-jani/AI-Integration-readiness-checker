import { env } from "@/lib/config/env";
import { AnthropicProvider } from "./anthropic";
import { GeminiProvider } from "./gemini";
import { GroqProvider, OpenRouterProvider } from "./openrouter";
import type { ChainEntry } from "./chain";
import {
  InvalidModelOutputError,
  PolicyBlockedError,
  TransientProviderError,
  type LlmProvider,
  type StructuredRequest,
  type StructuredResult,
} from "./types";

export * from "./types";
export { runChain, cooldowns, type Attempt, type ChainEntry } from "./chain";

export type AiStage = "business" | "opportunities" | "narrative";

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const isLite = (model: string) => /lite|haiku|nano/i.test(model);

/**
 * The models for one step, in order, keeping only providers with a key. LLM_CHAIN=auto divides the free quotas:
 *  - Claude first in every step as soon as ANTHROPIC_API_KEY is set. Without a key it is simply left out.
 *  - Reading the business is easy work: Gemini Lite models (large free quota, seconds per answer) do it.
 *  - Writing the ideas is the hard part: the best Gemini model (only about 20 free requests a day) is kept for it, then
 *    another strong Gemini model (each has its own quota). Groq joins early as a safety net because it answers in seconds; the
 *    remaining Gemini models and OpenRouter's free models follow.
 * A custom LLM_CHAIN (e.g. "groq,gemini") is used exactly in the given order for every step.
 * Empty list = no AI: the built-in rule-based analyst (src/lib/intel/local) does the step.
 */
export function getProviderChain(stage: AiStage = "opportunities"): ChainEntry[] {
  const e = env();
  if (e.LLM_PROVIDER === "none") return [];
  const free = e.GEMINI_TIER === "free";
  const gemini = (models: string[]) => (e.GEMINI_API_KEY ? models.map((m) => entry(new GeminiProvider(e.GEMINI_API_KEY!, m, free))) : []);
  const others = list(e.GEMINI_FALLBACK_MODELS).filter((m) => m !== e.GEMINI_MODEL);
  const strong = others.filter((m) => !isLite(m));
  const groups: Record<string, () => ChainEntry[]> = {
    anthropic: () => (e.ANTHROPIC_API_KEY ? [entry(new AnthropicProvider(e.ANTHROPIC_API_KEY, e.ANTHROPIC_MODEL))] : []),
    // The best model usually needs 20-35 s, so the next one starts later than usual beside it.
    gemini: () => gemini([e.GEMINI_MODEL]).map((c) => ({ ...c, hedgeMs: 28_000 })),
    "gemini-fallbacks": () => gemini(others),
    "gemini-strong": () => gemini(strong),
    "gemini-strong-1": () => gemini(strong.slice(0, 1)),
    "gemini-strong-2": () => gemini(strong.slice(1)),
    "gemini-lite": () => gemini(others.filter(isLite)),
    openrouter: () => (e.OPENROUTER_API_KEY ? [entry(new OpenRouterProvider(e.OPENROUTER_API_KEY, e.OPENROUTER_MODEL))] : []),
    groq: () => (e.GROQ_API_KEY ? [entry(new GroqProvider(e.GROQ_API_KEY, e.GROQ_MODEL))] : []),
  };
  const auto = stage === "opportunities" ? "anthropic,gemini,gemini-strong-1,groq,gemini-strong-2,gemini-lite,openrouter" : "anthropic,gemini-lite,gemini-strong,groq,openrouter,gemini";
  const chain = list(e.LLM_CHAIN === "auto" ? auto : e.LLM_CHAIN).flatMap((name) => groups[name]?.() ?? []);
  const only = e.LLM_PROVIDER === "auto" ? null : e.LLM_PROVIDER;
  return chain
    .filter((c, i) => (!only || c.provider.id === only) && chain.findIndex((x) => x.key === c.key) === i)
    // Every Gemini model reads a business well, so for that step the first Gemini answer is final.
    .map((c) => (stage !== "opportunities" && c.provider.id === "gemini" ? { ...c, strong: true } : c));
}

const entry = (provider: LlmProvider): ChainEntry => ({
  key: `${provider.id}:${provider.model}`,
  provider,
  strong: ["gemini", "anthropic"].includes(provider.id) && !isLite(provider.model),
  // Paid Claude gives the best answer: give it time before spending the free quotas as well.
  ...(provider.id === "anthropic" ? { hedgeMs: 70_000 } : {}),
});

/** First provider in the chain, or null (kept for callers that only need to know whether AI is configured). */
export function getProvider(): LlmProvider | null {
  return getProviderChain()[0]?.provider ?? null;
}

/** Whether a pipeline step may use AI (AI_STAGES). Everything else is done by code. */
export function aiAllowedFor(stage: AiStage): boolean {
  return env().AI_STAGES.split(",").map((x) => x.trim()).includes(stage);
}

export interface CallLog {
  promptId: string;
  promptVersion: string;
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  status: "ok" | "invalid_output" | "error" | "policy_blocked";
  error?: string;
}

export interface CallOptions {
  /** True if any input came from a confidential source (uploaded client documents). */
  containsConfidential: boolean;
  timeoutMs: number;
  log: (entry: CallLog) => Promise<void> | void;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  /** false = on a rate limit/overload, fail at once so the chain can try the next provider (default true). */
  retryTransient?: boolean;
  /** Cancels the call, e.g. because another model has already answered. */
  signal?: AbortSignal;
}

/**
 * The single entry point for model calls:
 *  - data policy: confidential inputs never go to a provider that may train on them
 *  - timeout per attempt
 *  - retries: transient errors with backoff; invalid output once more with the validation error as feedback
 *  - every attempt is logged (tokens, latency, outcome) for cost tracking and evaluation
 */
export async function callStructured<T>(provider: LlmProvider, req: StructuredRequest<T>, opts: CallOptions): Promise<StructuredResult<T>> {
  const base = { promptId: req.promptId, promptVersion: req.promptVersion, provider: provider.id, model: provider.model };
  if (opts.containsConfidential && provider.trainsOnInputs) {
    await opts.log({ ...base, latencyMs: 0, status: "policy_blocked", error: "confidential input + training provider" });
    throw new PolicyBlockedError(
      `${provider.id} (${provider.model}) may use inputs for training, so confidential documents cannot be sent to it. Use a paid/no-training provider.`,
    );
  }
  const maxAttempts = opts.maxAttempts ?? 3;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let feedback = "";
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const started = Date.now();
    try {
      const result = await provider.generateStructured(
        feedback ? { ...req, user: `${req.user}\n\n<previous_attempt_error>\nYour previous output was rejected: ${feedback}\nReturn corrected JSON that satisfies the schema.\n</previous_attempt_error>` } : req,
        opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(opts.timeoutMs)]) : AbortSignal.timeout(opts.timeoutMs),
      );
      await opts.log({ ...base, inputTokens: result.inputTokens, outputTokens: result.outputTokens, latencyMs: Date.now() - started, status: "ok" });
      return result;
    } catch (err) {
      lastError = err;
      const latencyMs = Date.now() - started;
      if (opts.signal?.aborted) {
        await opts.log({ ...base, latencyMs, status: "error", error: "cancelled: another model answered first" });
        throw err;
      }
      if (err instanceof InvalidModelOutputError) {
        await opts.log({ ...base, latencyMs, status: "invalid_output", error: err.message.slice(0, 500) });
        feedback = err.message.slice(0, 800);
        continue;
      }
      await opts.log({ ...base, latencyMs, status: "error", error: String((err as Error)?.message ?? err).slice(0, 500) });
      if (err instanceof TransientProviderError && opts.retryTransient !== false && attempt < maxAttempts) {
        await sleep(Math.min(err.retryAfterMs ?? 2000 * attempt, 30_000));
        continue;
      }
      if ((err as Error)?.name === "TimeoutError" && opts.retryTransient !== false && attempt < maxAttempts) continue;
      throw err;
    }
  }
  throw lastError;
}
