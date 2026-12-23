import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { clipToSchema } from "./clip";
import { slimSchema } from "./slim-schema";
import { stripFences } from "./openai-compatible";
import { InvalidModelOutputError, QuotaExceededError, TransientProviderError, type LlmProvider, type StructuredRequest, type StructuredResult } from "./types";

/** Google Gemini adapter (default; free tier available). Uses native JSON-schema constrained output. */
export class GeminiProvider implements LlmProvider {
  readonly id = "gemini" as const;
  private client: GoogleGenAI;

  constructor(
    apiKey: string,
    readonly model: string,
    readonly trainsOnInputs: boolean,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  /** Models that rejected the constrained schema ("too many states"): use plain JSON mode + schema in the prompt. */
  private static plainJson = new Set<string>();

  async generateStructured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<StructuredResult<T>> {
    const jsonSchema = toGeminiSchema(slimSchema(z.toJSONSchema(req.schema)));
    let res;
    try {
      res = await this.call(req, signal, jsonSchema, GeminiProvider.plainJson.has(this.model));
    } catch (err) {
      // Smaller models cannot compile large schemas into constrained decoding: retry once with the schema as instructions.
      if (err instanceof ApiError && err.status === 400 && /too many states|schema.*(complex|too large)|constraint/i.test(err.message) && !GeminiProvider.plainJson.has(this.model)) {
        GeminiProvider.plainJson.add(this.model);
        res = await this.call(req, signal, jsonSchema, true).catch((e) => Promise.reject(this.mapError(e)));
      } else throw this.mapError(err);
    }
    return this.parse(req, res);
  }

  private call<T>(req: StructuredRequest<T>, signal: AbortSignal, jsonSchema: Record<string, unknown>, plain: boolean) {
    return this.client.models.generateContent({
      model: this.model,
      contents: [{ role: "user", parts: [{ text: req.user }] }],
      config: {
        systemInstruction: plain
          ? `${req.system}\n\nReturn ONLY one JSON object (no prose, no markdown fences) that validates against this JSON Schema:\n${JSON.stringify(jsonSchema)}`
          : req.system,
        responseMimeType: "application/json",
        ...(plain ? {} : { responseJsonSchema: jsonSchema }),
        // These models think at "high" by default: over a minute per answer. "low" gave equally well-cited ideas in 10-35 s.
        ...(/^gemini-(3|4|helium)/.test(this.model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        maxOutputTokens: req.maxOutputTokens ?? 16_000,
        abortSignal: signal,
      },
    });
  }

  private mapError(err: unknown): unknown {
    // Free tier: RESOURCE_EXHAUSTED with a per-day quota means "come back tomorrow" -> skip, don't wait.
    // The word "quota" is in every 429, also for the per-minute limit, so look for the daily quota id.
    const wait = err instanceof ApiError ? Number(/"?retryDelay"?\s*:\s*"?(\d+)/.exec(err.message)?.[1]) * 1000 || undefined : undefined;
    if (err instanceof ApiError && err.status === 429 && /per ?day|daily/i.test(err.message)) {
      return new QuotaExceededError(`Gemini ${this.model}: free requests for today are used up`, wait);
    }
    if (err instanceof ApiError && (err.status === 429 || err.status >= 500)) {
      return new TransientProviderError(`Gemini ${err.status}: ${err.message.slice(0, 200)}`, err.status === 429 ? (wait ?? 60_000) : 5_000);
    }
    return err;
  }

  private parse<T>(req: StructuredRequest<T>, res: Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>): StructuredResult<T> {
    const raw = stripFences(res.text ?? "");
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new InvalidModelOutputError("Gemini returned non-JSON output", raw.slice(0, 2000));
    }
    const parsed = req.schema.safeParse(clipToSchema(json, z.toJSONSchema(req.schema)));
    if (!parsed.success) {
      throw new InvalidModelOutputError(`Schema validation failed: ${z.prettifyError(parsed.error).slice(0, 1500)}`, raw.slice(0, 2000));
    }
    return {
      data: parsed.data,
      inputTokens: res.usageMetadata?.promptTokenCount,
      outputTokens: res.usageMetadata?.candidatesTokenCount,
    };
  }
}

/**
 * Gemini accepts a subset of JSON Schema. Keep only widely supported keywords; length/pattern limits are
 * still enforced afterwards by the zod schema, so nothing is lost in validation.
 */
const KEEP = new Set(["type", "properties", "required", "items", "enum", "description", "anyOf", "minItems", "maxItems", "nullable", "format", "additionalProperties"]);
export function toGeminiSchema(node: unknown): Record<string, unknown> {
  if (Array.isArray(node)) return node.map(toGeminiSchema) as unknown as Record<string, unknown>;
  if (!node || typeof node !== "object") return node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (!KEEP.has(k)) continue;
    if (k === "properties") {
      out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, toGeminiSchema(pv)]));
    } else if (k === "items" || k === "anyOf") {
      out[k] = toGeminiSchema(v);
    } else if (k === "format" && !["date-time", "date", "enum"].includes(String(v))) {
      continue;
    } else {
      out[k] = v;
    }
  }
  return out;
}
