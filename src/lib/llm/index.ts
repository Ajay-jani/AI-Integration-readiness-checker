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
export { runChain, cooldowns, type ChainEntry } from "./chain";

/**
 * The AI providers to try, in order (LLM_CHAIN), keeping only those with a key. Free setup:
 * Gemini (best free model, then fallback models — each its own free quota, same key) → OpenRouter free models → Groq free
 * → Claude (paid key, optional) → rule-based analyst.
 * Empty list = no AI: the business and opportunity stages use the built-in rule-based analyst (src/lib/intel/local).
 */
export function getProviderChain(): ChainEntry[] {
  const e = env();
  if (e.LLM_PROVIDER === "none") return [];
  const only = e.LLM_PROVIDER === "auto" ? null : e.LLM_PROVIDER;
  const out: ChainEntry[] = [];
  for (const name of e.LLM_CHAIN.split(",").map((x) => x.trim()).filter(Boolean)) {
    const family = name === "gemini-fallbacks" || name === "gemini-lite" ? "gemini" : name;
    if (only && family !== only) continue;
    if (name === "gemini" && e.GEMINI_API_KEY) out.push(entry(new GeminiProvider(e.GEMINI_API_KEY, e.GEMINI_MODEL, e.GEMINI_TIER === "free")));
    if ((name === "gemini-fallbacks" || name === "gemini-lite") && e.GEMINI_API_KEY)
      for (const m of e.GEMINI_FALLBACK_MODELS.split(",").map((x) => x.trim()).filter((x) => x && x !== e.GEMINI_MODEL))
        out.push(entry(new GeminiProvider(e.GEMINI_API_KEY, m, e.GEMINI_TIER === "free")));
    if (name === "openrouter" && e.OPENROUTER_API_KEY) out.push(entry(new OpenRouterProvider(e.OPENROUTER_API_KEY, e.OPENROUTER_MODEL)));
    if (name === "groq" && e.GROQ_API_KEY) out.push(entry(new GroqProvider(e.GROQ_API_KEY, e.GROQ_MODEL)));
    if (name === "anthropic" && e.ANTHROPIC_API_KEY) out.push(entry(new AnthropicProvider(e.ANTHROPIC_API_KEY, e.ANTHROPIC_MODEL)));
  }
  return out;
}

const entry = (provider: LlmProvider): ChainEntry => ({ key: `${provider.id}:${provider.model}`, provider, strong: ["gemini", "anthropic"].includes(provider.id) && !/lite|haiku/i.test(provider.model) });

/** First provider in the chain, or null (kept for callers that only need to know whether AI is configured). */
export function getProvider(): LlmProvider | null {
  return getProviderChain()[0]?.provider ?? null;
}

/** Whether a pipeline step may use AI (AI_STAGES). Everything else is done by code. */
export function aiAllowedFor(stage: "business" | "opportunities" | "narrative"): boolean {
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
        AbortSignal.timeout(opts.timeoutMs),
      );
      await opts.log({ ...base, inputTokens: result.inputTokens, outputTokens: result.outputTokens, latencyMs: Date.now() - started, status: "ok" });
      return result;
    } catch (err) {
      lastError = err;
      const latencyMs = Date.now() - started;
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
