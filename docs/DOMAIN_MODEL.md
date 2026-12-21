# Domain model

Source of truth: `src/lib/db/schema.ts`.

| Entity | Meaning | Key fields |
|---|---|---|
| Workspace | Tenant boundary (single "Encircle" workspace in v1) | name |
| Assessment | One analysis of one target | targetUrl, host, status (queued/running/completed/partial/failed), config, versions |
| StageRun | Execution record per stage | stage, status (pending/running/succeeded/skipped/failed), message, stats |
| Source | Where evidence came from | kind (website/document), confidential, metadata (robots, errors) |
| Page | A fetched page | url, finalUrl, pageType, httpStatus, extracted (signals, forms…) |
| Evidence | An observable fact with location | ref `E12`, kind, location, excerpt, confidential, signal, hash |
| Finding | Technology / capability with certainty | type, key, certainty, confidence, method, limitations |
| BusinessProfile | Cited understanding of the business | data (claims with refs), sufficiency, grounding stats |
| Opportunity | Catalogue-bounded AI recommendation | categoryId, data, scores, priorityScore, feasibility, rank, evidenceRefs |
| Question | Open question for the client | question, why |
| Report | Narrative + snapshot | narrative (source model/deterministic) |
| LlmCall | Audit row per model attempt | provider, model, tokens, latency, status |

## Vocabularies
- **Certainty:** confirmed (decisive or ≥2 independent strong signals) · inferred (1 strong signal or implied) ·
  possible (weak only, or seen only on another host). Unknowns are expressed as questions/limitations, never as findings.
- **Feasibility:** ready · with_prerequisites · needs_discovery · not_recommended (rules in `rubric.ts#classify`).
- **Evidence kinds:** http_header, cookie, script_src, html_marker, meta_tag, text_excerpt, heading, form, structured_data,
  navigation, robots, sitemap, document_excerpt, …
- **Sufficiency:** sufficient · partial · insufficient — insufficient skips opportunity generation.
