import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { clipToSchema } from "./clip";
import { InvalidModelOutputError, TransientProviderError, type LlmProvider, type StructuredRequest, type StructuredResult } from "./types";

/**
 * Claude adapter (paid, optional). It switches itself on when ANTHROPIC_API_KEY is set and then goes first in every
 * step; without a key it is left out. Anthropic's commercial API terms do not use API inputs for training, so
 * confidential sources are allowed here. If Claude declines or fails, the chain moves on to the free models.
 */
export class AnthropicProvider implements LlmProvider {
  readonly id = "anthropic" as const;
  readonly trainsOnInputs = false;
  private client: Anthropic;

  constructor(
    apiKey: string,
    readonly model: string,
    fetchImpl?: typeof fetch,
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 1, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  }

  async generateStructured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<StructuredResult<T>> {
    try {
      const response = await this.client.messages.parse(
        {
          model: this.model,
          max_tokens: req.maxOutputTokens ?? 16_000,
          system: req.system,
          messages: [{ role: "user", content: req.user }],
          output_config: { format: zodOutputFormat(req.schema as never), effort: "medium" },
        },
        { signal },
      );
      // Newer models can stop when their output never matched the schema: ask again (the string is newer than the SDK types).
      if ((response.stop_reason as string) === "schema_enforcement_failed") throw new InvalidModelOutputError("Output did not match the schema");
      if (response.stop_reason === "refusal") throw new InvalidModelOutputError("Model declined the request");
      if (response.stop_reason === "max_tokens") throw new InvalidModelOutputError("Output truncated at max_tokens");
      if (!response.parsed_output) throw new InvalidModelOutputError("No parsed output returned");
      // Re-validate with our own schema (refinements the API schema cannot express).
      const parsed = req.schema.safeParse(clipToSchema(response.parsed_output, z.toJSONSchema(req.schema)));
      if (!parsed.success) throw new InvalidModelOutputError(parsed.error.message.slice(0, 1500));
      return { data: parsed.data, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) throw new TransientProviderError("Claude rate limited", 20_000);
      if (err instanceof Anthropic.InternalServerError) throw new TransientProviderError("Claude server error", 5_000);
      // parse() throws a plain SDK error when the JSON is cut off or invalid; API errors keep their status.
      if (err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError)) throw new InvalidModelOutputError(err.message.slice(0, 500));
      throw err;
    }
  }
}
