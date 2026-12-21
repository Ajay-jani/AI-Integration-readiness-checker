# ADR 0001 — Free-tier stack: Vercel + Supabase + Inngest

**Status:** accepted (2026-12-21) · **Decider:** Encircle (user approval)

## Context
Must run at zero cost for now without reducing analysis quality. Assessments take minutes (crawl + several model calls),
longer than a comfortable single request.

## Decision
- **Vercel** (Next.js host). Hobby plan for internal evaluation.
- **Supabase Postgres** (free tier) via Drizzle + postgres-js (`prepare:false` for the pooler). Local dev uses embedded
  **PGlite** — zero setup, same SQL and migrations.
- **Inngest** (free tier, 50k executions/month) for durable background steps; inline `after()` runner locally.

## Consequences
- Each stage is a separate step → retries are per stage and no step approaches the function time limit.
- **Vercel Hobby is for non-commercial/personal use.** Before using the tool for client work, move to Vercel Pro
  (paid). Flagged in KNOWN_LIMITATIONS.
- Supabase free projects pause after inactivity; first request after a pause is slow.
- Switching any piece later is configuration (DATABASE_URL, PIPELINE_RUNNER), not a rewrite.
