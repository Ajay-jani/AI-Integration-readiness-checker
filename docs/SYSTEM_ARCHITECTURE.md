# System architecture

```
Browser ──► Next.js 16 on Vercel Hobby (free) ───────────────────────────────────────┐
             │  proxy.ts (guards /admin)   public: / → /scan/[id]   team: /admin      │
             │  Server Action: startScan (rate limit) ─► createAssessment ─► Postgres │
             │        └─► after(): runAssessment inline (maxDuration 300 s)          │
             │            [optional: inngest.send → /api/inngest durable steps]      │
             │  Pages (Suspense + connection()) ◄── report/queries.ts ◄── DB         │
             │  /api/assessments/[id]/progress (polled every 2.5 s)                  │
             │        runAssessment: discover → detect → business → opportunities →  │
             │                       score → report → finalise                       │
             │             │ safeFetch (SSRF-guarded undici) ──► target website      │
             │             │ business/opportunities: local analyst (default, no API) │
             │             │   or free chain ► Gemini→OpenRouter→Groq (recs only)    │
```

## Layers (`src/lib`)
| Layer | Responsibility | Depends on |
|---|---|---|
| `config/env.ts` | Validated configuration, production guards | zod |
| `security/` | URL policy, DNS-pinned fetch with size/time/redirect limits | undici, ipaddr.js |
| `sources/website`, `sources/documents` | Turn a source into pages + **evidence** rows | security |
| `detect/` | Deterministic fingerprints → technology + capability findings | - (pure) |
| `llm/` | Provider interface, structured output, retries, policy block, call log | SDKs |
| `intel/` | Catalogue, schemas, prompts, grounding (citation verification) | llm |
| `intel/local/` | **Local analyst** (default): text utils, industry/segment taxonomy, citer, business + opportunity rules | - (pure) |
| `scoring/` | Rubric → priority score + feasibility class | - (pure) |
| `pipeline/` | Stage orchestration, idempotent stage runs, Inngest + inline runners | all |
| `report/` | Read models for UI | db |
| `db/` | Drizzle schema + client (PGlite dev / postgres-js prod) | - |

## Key design decisions
See `docs/DECISIONS/`. In short: free-tier stack (0001), Gemini free + confidential block (0002), no JS execution (0003),
shared access token until auth (0004), deterministic-first detection & scoring (0005), no-API local analyst +
inline runner on Vercel Hobby (0006), public lead tool + admin (0007), free AI chain with AI only for
recommendations (0008).

## Execution model
- Each stage is a `step.run`, so Inngest retries a failed stage without redoing earlier ones and each step stays well
  under Vercel's function limit. `withStage` makes stages idempotent (unique `assessment_id + stage`).
- Required stages: discover, detect. Optional: business, opportunities, score - failures/skips produce a **partial**
  assessment with a deterministic report rather than a failure.
- Locally, `PIPELINE_RUNNER=inline` runs the same code via `after()` - no Inngest needed.

## Data flow invariants
- Evidence is immutable once stored; refs (`E1…`) are per assessment and sequential.
- Findings/opportunities reference evidence by id/ref; the UI renders refs as links into the evidence appendix.
- Versions (rules, rubric, prompts, catalogue, model) are written to `assessments.versions`.

## Public tool (0.3.0, ADR 0007)
```
startScan ─► createAssessment(origin=public, ipHash) ─► pipeline … ─► runScore: computeReadiness ─► assessments.readiness
/scan/[id] ─► getPublicReport (score, signals, cards only if a lead exists)
submitLead ─► leads row ─► after(): deliverAudit ─► renderAuditPdf (Chromium | null) ─► Nodemailer (visitor + NOTIFY_EMAIL)
requestWalkthrough ─► leads.walkthrough_requested_at ─► Nodemailer (NOTIFY_EMAIL)
crawler: client-rendered shell? ─► renderPage (Chromium; every request via safeFetch) ─► re-extract + extra signals
```
