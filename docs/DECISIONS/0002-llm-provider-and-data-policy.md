# ADR 0002 - LLM provider: Gemini free tier by default, provider-independent, confidential block

**Status:** accepted (2026-12-21)

## Context
User asked whether the Claude API is required and whether this can be free. Claude has no free API tier. Google's Gemini
API has a free tier, but its terms allow Google to use free-tier inputs to improve its products.

## Decision
- `LlmProvider` interface with structured output; adapters for **Gemini** (`@google/genai`, default, free) and
  **Claude** (`@anthropic-ai/sdk`, `claude-opus-5-5`, paid, does not train on API inputs). `LLM_PROVIDER=none` is valid.
- Providers declare `trainsOnInputs`. Gemini free → `true` (`GEMINI_TIER=paid` → `false`).
- `callStructured` **refuses to send confidential evidence** (uploaded client documents) to a provider with
  `trainsOnInputs = true`; the stage is skipped with a clear message. Public website content is allowed - it is public.
- Accuracy does not depend on model size alone: detection, certainty and scoring are deterministic (ADR 0005); model
  output is schema-validated, citation-checked and retried.

## Consequences
- Free today; switching to Claude (or paid Gemini) is two env vars.
- Free-tier rate limits can slow AI stages; retries with back-off handle 429s.
- Claude server-side refusal fallbacks are not enabled (optional; can be added when Claude becomes the default).
