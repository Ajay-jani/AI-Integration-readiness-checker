# AI & detection evaluation

## What is measured today
| Metric | How | Current result | Target |
|---|---|---|---|
| Detection precision / recall | `npm run eval:detect` over labelled cases (`tests/fixtures/detection-cases.ts`) | 100% / 100% on **6 synthetic cases** | ≥95% / ≥90% on ≥30 real sites |
| Misleading-mention resistance | fixture with prose naming Shopify/WordPress/etc. | 0 false positives | 0 |
| Grounding | unit tests: invalid refs dropped, weak support flagged | passing | - |
| Structured output validity | zod parse + retry with feedback; `llm_calls.status` | logged per call | ≥98% valid within 3 attempts |
| Unsupported-claim rate | `grounding.droppedUncited / claims` per assessment (shown in "Assessment quality") | logged | <10% |

**Honest status:** the detection benchmark is synthetic. It proves the rules and aggregation behave as designed; it does
not prove real-world coverage. The AI stages have not yet been run against a live model in this environment (no key).

## Next evaluation milestone (M4)
1. Build a real-site set: 30+ public sites across WordPress, Shopify, Webflow, Next.js, custom; label stack manually
   from authoritative sources (owner confirmation where possible). Store snapshots, not live fetches, for repeatability.
2. Business-profile review: 10 sites, consultant rates each claim correct/incorrect/unsupported.
3. Opportunity review: 10 sites, consultant marks each opportunity useful / generic / wrong; target ≥70% useful.
4. Re-run on every rules/prompt/catalogue version bump; record in CHANGELOG.

## Guardrails that make AI output trustworthy
Catalogue-bounded opportunities · mandatory citations verified in code · scores computed in code · number check on
narrative · temperature 0 (Gemini) · versioned prompts · every attempt logged.
