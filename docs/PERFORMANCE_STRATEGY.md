# Performance strategy

| Concern | Approach |
|---|---|
| Crawl time | Concurrency 3, homepage first, priority frontier, page-type caps, 15 s per-request timeout, bodies dropped after extraction |
| Memory | 3 MB decompressed cap per page; HTML scan capped at 2 MB; text capped at 20k chars/page; evidence inserted in batches of 200 |
| Model cost/latency | One evidence pack ≤60k chars reused across stages; 3 model calls per assessment (business, opportunities, narrative) + retries only on invalid output |
| Serverless limits | Each stage is its own Inngest step (well under Vercel's function limit); progress polled, not streamed |
| UI | Partial prerendering: static shells, data streamed inside Suspense; report pages read once per request; no client JS except nav, form, progress, print |
| Database | Unique indexes (assessment, ref) / (assessment, hash) on evidence, (assessment, stage) on stage runs, (assessment, final URL) on pages. Add secondary indexes on other `assessment_id` columns before data volume grows (M5). |

Measured locally (10-page crawl of encircle-ai.vercel.app, no AI): **2.8 s end to end**; summary page render ~70 ms warm.
AI-stage timings to be measured once a Gemini key is configured.
