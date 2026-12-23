import type { z } from "zod";

export interface StructuredRequest<T> {
  promptId: string;
  promptVersion: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxOutputTokens?: number;
}

export interface StructuredResult<T> {
  data: T;
  inputTokens?: number;
  outputTokens?: number;
}

export interface LlmProvider {
  readonly id: "gemini" | "anthropic" | "openrouter" | "groq" | "mock";
  readonly model: string;
  /** True when the provider's terms allow it to use inputs to improve its models (e.g. Gemini free tier). */
  readonly trainsOnInputs: boolean;
  /** Characters of evidence that fit one request on this provider/tier (default: the stage's own size). */
  readonly promptBudgetChars?: number;
  generateStructured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<StructuredResult<T>>;
}

/** Thrown when model output fails schema validation; the caller may retry with feedback. */
export class InvalidModelOutputError extends Error {
  constructor(message: string, public readonly raw?: string) {
    super(message);
    this.name = "InvalidModelOutputError";
  }
}

/** Retryable provider error (rate limit / overload / 5xx). */
export class TransientProviderError extends Error {
  constructor(message: string, public readonly retryAfterMs?: number) {
    super(message);
    this.name = "TransientProviderError";
  }
}

export class PolicyBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PolicyBlockedError";
  }
}

/** Daily/monthly free quota used up (or no credit): skip this provider for a while instead of retrying. */
export class QuotaExceededError extends Error {
  constructor(message: string, public readonly retryAfterMs?: number) {
    super(message);
    this.name = "QuotaExceededError";
  }
}
