import { z } from "zod";
import { clipToSchema } from "./clip";
import { slimSchema } from "./slim-schema";
import { InvalidModelOutputError, QuotaExceededError, TransientProviderError, type LlmProvider, type StructuredRequest, type StructuredResult } from "./types";

/**
 * Adapter for OpenAI-compatible chat APIs (OpenRouter, Groq, …). Fixed vendor endpoints, never user-supplied URLs.
 * JSON output: strict json_schema first; if the model/endpoint does not support it (common on free models), retry once
 * in json_object mode with the schema in the instructions. Zod validates the result either way.
 */
export interface OpenAICompatibleOptions {
  id: "openrouter" | "groq";
  endpoint: string;
  apiKey: string;
  /** One model id, or several (tried in order, one request each). */
  models: string[];
  trainsOnInputs: boolean;
  /** Hard cap on output tokens (free tiers count max_tokens against per-minute token limits). */
  maxOutputTokens?: number;
  /** Characters of evidence this provider can take in one request (smaller for tight free tiers). */
  promptBudgetChars?: number;
  extraHeaders?: Record<string, string>;
  /** OpenRouter only: require endpoints that support the JSON-schema parameter. */
  openRouter?: boolean;
  /** Resolve model ids at call time (OpenRouter "auto" = current free models). */
  modelResolver?: () => Promise<string[]>;
  /** Extra request fields for this vendor (e.g. Groq reasoning_effort). */
  extraBody?: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}

type Mode = "json_schema" | "json_object";

export class OpenAICompatibleProvider implements LlmProvider {
  readonly id: "openrouter" | "groq";
  readonly model: string;
  readonly trainsOnInputs: boolean;
  readonly promptBudgetChars?: number;
  private modeFor = new Map<string, Mode>();

  constructor(private readonly o: OpenAICompatibleOptions) {
    this.id = o.id;
    this.model = o.models.join(",");
    this.trainsOnInputs = o.trainsOnInputs;
    this.promptBudgetChars = o.promptBudgetChars;
  }

  async generateStructured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<StructuredResult<T>> {
    const models = this.o.modelResolver ? await this.o.modelResolver() : this.o.models;
    let last: unknown;
    // Free models are often rate-limited at their source: try each model in turn (one request each).
    // An account-level quota (e.g. free requests per day) stops at once - the other models share it.
    for (const model of models) {
      if (signal.aborted) break;
      try {
        return await this.withFormatFallback(req, signal, model);
      } catch (err) {
        last = err;
        if (err instanceof QuotaExceededError || (err as Error)?.name === "AbortError" || (err as Error)?.name === "TimeoutError") throw err;
        if (/\b(401|403)\b/.test(String((err as Error)?.message))) throw err; // bad key: same for every model
      }
    }
    throw last ?? new Error(`${this.id}: no model available`);
  }

  private async withFormatFallback<T>(req: StructuredRequest<T>, signal: AbortSignal, model: string): Promise<StructuredResult<T>> {
    const mode = this.modeFor.get(model) ?? "json_schema";
    try {
      return await this.request(req, signal, mode, model);
    } catch (err) {
      if (mode === "json_schema" && err instanceof UnsupportedFormatError) {
        this.modeFor.set(model, "json_object"); // remember for the rest of this server instance
        return this.request(req, signal, "json_object", model);
      }
      throw err;
    }
  }

  private async request<T>(req: StructuredRequest<T>, signal: AbortSignal, mode: Mode, model: string): Promise<StructuredResult<T>> {
    const schema = z.toJSONSchema(req.schema);
    const system =
      mode === "json_schema"
        ? req.system
        : `${req.system}\n\nReturn ONLY one JSON object (no prose, no markdown fences) that validates against this JSON Schema:\n${JSON.stringify(schema)}`;
    const maxTokens = Math.min(req.maxOutputTokens ?? 16_000, this.o.maxOutputTokens ?? 16_000);
    const body: Record<string, unknown> = {
      model,
      max_tokens: maxTokens,
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: req.user },
      ],
      response_format:
        mode === "json_schema"
          ? { type: "json_schema", json_schema: { name: req.promptId.replace(/[^a-zA-Z0-9_-]/g, "_"), strict: true, schema: slimSchema(schema) } }
          : { type: "json_object" },
    };
    Object.assign(body, this.o.extraBody);
    if (this.o.openRouter && mode === "json_schema") body.provider = { require_parameters: true };
    const res = await (this.o.fetchImpl ?? fetch)(this.o.endpoint, {
      method: "POST",
      signal,
      headers: { authorization: `Bearer ${this.o.apiKey}`, "content-type": "application/json", ...this.o.extraHeaders },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = (await res.text()).slice(0, 400);
      const label = `${this.id} ${model} ${res.status}`;
      if (res.status === 429) {
        // Daily/monthly quota vs short burst limit: the caller skips this provider for longer on quota.
        if (/per[- ]day|daily|requests per day|RPD|exceeded your|quota/i.test(text) && !/upstream/i.test(text)) throw new QuotaExceededError(`${label}: ${text}`);
        const after = Number(res.headers.get("retry-after"));
        throw new TransientProviderError(`${label}: ${text}`, Number.isFinite(after) && after > 0 ? after * 1000 : undefined);
      }
      if (res.status === 402) throw new QuotaExceededError(`${label}: ${text}`);
      if (res.status >= 500) throw new TransientProviderError(`${label}: ${text}`, 5_000);
      // Groq checks the answer itself: the model wrote something outside the schema, so ask again with the reason.
      if (res.status === 400 && /does not match the expected schema|json_validate_failed|failed to (generate|validate) json/i.test(text)) throw new InvalidModelOutputError(`${label}: ${text}`);
      if (mode === "json_schema" && (res.status === 400 || res.status === 404 || res.status === 422) && /response_format|json_schema|structured|require_parameters|no endpoints|not supported/i.test(text)) {
        throw new UnsupportedFormatError(`${label}: ${text}`);
      }
      throw new Error(`${label}: ${text}`);
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string | null }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string; code?: number };
    };
    if (json.error) {
      const msg = `${this.id}: ${json.error.message ?? "error"}`;
      if (json.error.code === 429) throw new TransientProviderError(msg, 20_000);
      throw new Error(msg);
    }
    const choice = json.choices?.[0];
    if (choice?.finish_reason === "length") throw new InvalidModelOutputError("Output truncated at max_tokens");
    const raw = stripFences(choice?.message?.content ?? "");
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      throw new InvalidModelOutputError(`${this.id} returned non-JSON output`, raw.slice(0, 2000));
    }
    const parsed = req.schema.safeParse(clipToSchema(parsedJson, schema));
    if (!parsed.success) throw new InvalidModelOutputError(`Schema validation failed: ${z.prettifyError(parsed.error).slice(0, 1500)}`, raw.slice(0, 2000));
    return { data: parsed.data, inputTokens: json.usage?.prompt_tokens, outputTokens: json.usage?.completion_tokens };
  }
}

class UnsupportedFormatError extends Error {}

/** Some models wrap JSON in ```json fences even in JSON mode. */
export function stripFences(s: string): string {
  const t = s.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  return m ? m[1] : t;
}

// ------------------------------------------------------------------------------------------------ OpenRouter free models

interface OpenRouterModel {
  id: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  supported_parameters?: string[];
}

/**
 * Free model ids change often, so with OPENROUTER_MODEL=auto we read the public model list (no key needed) and pick
 * free models with a large context, preferring ones that support structured output. Cached per server instance.
 */
export function pickFreeModels(list: OpenRouterModel[], max = 4): string[] {
  const free = list.filter(
    (m) =>
      m.id.endsWith(":free") &&
      !m.id.startsWith("~") && // "~…-latest" aliases duplicate a listed model
      Number(m.pricing?.prompt ?? "1") === 0 &&
      Number(m.pricing?.completion ?? "1") === 0 &&
      (m.context_length ?? 0) >= 32_000 &&
      (m.supported_parameters ?? []).includes("response_format") && // needed for JSON output
      !isTinyModel(m.id),
  );
  const score = (m: OpenRouterModel) => {
    const p = m.supported_parameters ?? [];
    return (p.includes("structured_outputs") ? 2 : 0) + (p.includes("response_format") ? 1 : 0);
  };
  return free
    .sort((a, b) => score(b) - score(a) || (b.context_length ?? 0) - (a.context_length ?? 0))
    .slice(0, max)
    .map((m) => m.id);
}

/** Models under ~20B parameters (e.g. "lfm-3-1.7b") are too weak for evidence-grounded recommendations. */
function isTinyModel(id: string): boolean {
  const m = /[-_/](\d+(?:\.\d+)?)b(?:[-_:]|$)/i.exec(id);
  return m ? Number(m[1]) < 20 : false;
}

const freeCache = globalThis as unknown as { __orFree?: { at: number; ids: string[] } };

export async function openRouterFreeModels(fetchImpl: typeof fetch = fetch): Promise<string[]> {
  if (freeCache.__orFree && Date.now() - freeCache.__orFree.at < 3_600_000) return freeCache.__orFree.ids;
  const res = await fetchImpl("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`OpenRouter model list ${res.status}`);
  const ids = pickFreeModels(((await res.json()) as { data?: OpenRouterModel[] }).data ?? []);
  if (!ids.length) throw new Error("OpenRouter lists no free models right now");
  freeCache.__orFree = { at: Date.now(), ids };
  return ids;
}
