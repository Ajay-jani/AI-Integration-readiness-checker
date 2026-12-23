# ADR 0008 - Free AI provider chain, AI only for recommendations

**Status:** accepted · 2026-12-21

## Context
The team has no paid AI key and deploys on Vercel Hobby. Free AI tiers have small, changing daily limits: Gemini per
model, OpenRouter about 50/day without credit, Groq about 100/day per model. The plan asks that facts and scores come
from code, and that AI is used only to suggest features.

## Decision
**Update 2026-12-23 (0.10.0), replaces the strict order below:** the work is divided per step and models overlap instead of
waiting for each other (`getProviderChain`, `runChain`). Reasons, measured on real prompts: Lite models described four
businesses correctly in 3-17 s; Hydrogen wrote the best-cited ideas but has 20 free requests a day; Groq answers in about
4 s but takes 8,000 tokens a minute; OpenRouter's free models answered 0 of 10 calls, so they are last. Claude goes first
when a key is set. Trade-off: a slow scan can use requests from several free quotas, and page text can reach more than one service.

**Update 2026-12-22 (0.8.0):** AI also drafts the business understanding (`AI_STAGES=business,opportunities`): on real sites
the keyword rules named the wrong industry for 2 of 7. Busy strong models are retried before weaker ones.

- AI drafts only the opportunity recommendations by default (`AI_STAGES=opportunities`). Detection, business
  understanding, scores and report wording are code.
- Providers are tried in order (`LLM_CHAIN`): Gemini 4 Hydrogen → Gemini fallback models → OpenRouter `:free` models →
  Groq → Claude (paid, optional; added once live as the reliable last AI step). The built-in rule-based analyst is the last resort.
- Each provider gets one quick attempt inside Vercel's 300 s budget. Quota-exhausted, rate-limited or misconfigured
  providers are skipped for a while (in-memory, per server instance).
- AI output goes through the same citation grounding as before. If none survives, the rule-based analyst answers.
- Free providers are treated as training on inputs: only public website text is sent, never leads, and confidential
  documents are blocked (`callStructured`).

## Consequences
- Roughly one AI request per scan. About 100–300 AI-drafted scans a day across the free tiers, then rule-based.
- Cooldowns reset on a cold start (serverless). Worst case is one extra fast failing call.
- The plan's "Claude default" becomes "Claude if a key is added", listed in `PLAN_COMPLIANCE.md`.
