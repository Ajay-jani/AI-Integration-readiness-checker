import { OpenAICompatibleProvider, openRouterFreeModels } from "./openai-compatible";

/**
 * OpenRouter (plan option). Free models (`:free`) are used in the free setup; a paid model id also works.
 * Data policy: upstream providers' retention varies and free endpoints may train on inputs, so it is treated as a
 * provider that MAY train on inputs: confidential documents are never sent to it.
 */
export class OpenRouterProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string, model: string | string[], fetchImpl?: typeof fetch) {
    super({
      id: "openrouter",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      apiKey,
      models: Array.isArray(model) ? model : [model],
      // "auto" = whichever free models OpenRouter lists right now (names change often).
      modelResolver: model === "auto" ? () => openRouterFreeModels(fetchImpl) : undefined,
      trainsOnInputs: true,
      maxOutputTokens: 12_000,
      promptBudgetChars: 30_000,
      extraHeaders: { "x-title": "AI Integration Readiness Checker" },
      openRouter: true,
      fetchImpl,
    });
  }
}

/** Groq free tier: small per-minute token limits, so a compact prompt and a low output cap. */
export class GroqProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string, model: string, fetchImpl?: typeof fetch) {
    super({
      id: "groq",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey,
      models: [model],
      trainsOnInputs: false,
      maxOutputTokens: 3_000,
      promptBudgetChars: 7_000,
      // gpt-oss models think before answering; thinking tokens count against the output cap and the free TPM limit.
      extraBody: /gpt-oss/.test(model) ? { reasoning_effort: "low" } : undefined,
      fetchImpl,
    });
  }
}
