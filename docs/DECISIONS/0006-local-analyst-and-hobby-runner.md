# ADR 0006 — No-API local analyst by default; pipeline runs inside the request on Vercel Hobby

Status: accepted · 2026-12-21

## Context
Encircle will run this tool on free plans only: Vercel Hobby, Supabase free, no paid AI. Without an AI key the earlier build
skipped business understanding and opportunity discovery, which left a thin, template-like report.

## Decision
1. Add a deterministic **local analyst** (`src/lib/intel/local/`) that produces the same schema-valid `BusinessProfile` and
   `OpportunitiesOutput` an LLM would. It uses NLP-style techniques: weighted keyword cues, TF-IDF key phrases,
   structured data, page-type signals, and per-category rules. It runs when no provider is configured. Its output goes
   through the same grounding (citations must exist and match), so no claim appears without evidence.
2. Written in **TypeScript, not Python**. The techniques are the same; it runs in the same Vercel function with no extra
   service, cold start or cost.
3. Run the pipeline **inline** (via `after()`) in production. Crawl budget 200 s, analysis a few seconds, Hobby limit 300 s.
   Inngest stays as an option.

## Consequences
- Works at zero cost with no keys. Results are deterministic and fully testable.
- Wording is template-based and nuance is lower than a strong LLM; an optional key adds richer prose.
- Long crawls on slow sites can hit the 300 s limit → handled as a clear failure, not a stuck run.
