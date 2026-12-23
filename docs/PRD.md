# Product requirements (v1)

## Inputs
| Input | Status |
|---|---|
| Website URL (default) | ✅ built |
| Pasted client documentation (text, ≤200k chars, treated as confidential) | ✅ built |
| Crawl depth 10 / 25 / 50 pages, a few of every kind | ✅ built |
| File upload (PDF/DOCX), app-store listings, API specs, repo access | ⏳ later - source adapter interface is ready (`src/lib/sources/`) |

## Functional requirements
| # | Requirement | Where |
|---|---|---|
| F1 | Validate URL, block private/reserved targets (SSRF), friendly errors | `url-guard.ts`, new-assessment form |
| F2 | Polite crawl: robots.txt, sitemap, priority by page type, caps, crawl-delay | `crawler.ts` |
| F3 | Technology detection with certainty + evidence, ~100 rules | `detect/` |
| F4 | Capability detection (forms, search, accounts, checkout, booking, docs…) | `capabilities.ts` |
| F5 | Business profile with cited claims + sufficiency rating | `stages.ts#runBusiness` |
| F6 | Opportunities bounded by a 14-category catalogue, with rejections | `stages.ts#runOpportunities` |
| F7 | Transparent scoring (8 weighted criteria) + feasibility class | `rubric.ts` |
| F8 | Summary page + full report (16 sections) + evidence appendix + print/PDF | `app/(app)/assessments/[id]` |
| F9 | Background execution with progress, retries, partial results | `pipeline/` |
| F10 | Works without an AI key (deterministic report, clearly marked partial) | `runner.ts`, `stages.ts` |
| F11 | Methodology page exposing rules, rubric and versions | `/methodology` |

## Report sections (full report)
1 Executive summary · 2 Business understanding · 3 Existing application overview · 4 Technology assessment ·
5 Current capabilities · 6 AI opportunity discovery · 7 Prioritisation · 8 Technical feasibility (per opportunity) ·
9 Integration architecture · 10 Required data & APIs · 11 Security & privacy · 12 Implementation complexity ·
13 Cost considerations · 14 Roadmap · 15 Unknowns & information gaps · 16 Evidence & sources.

## Non-functional
- Assessment of up to 50 pages completes in < 5 min (crawl ≈ 10–40 s; AI stages ≈ 1–3 min on Gemini free tier).
- No secret or confidential text in logs; LLM call log stores tokens/latency/status only.
- WCAG 2.2 AA colour contrast, keyboard navigation, visible focus, reduced motion.
- Every report reproducible: rule/rubric/prompt/catalogue versions stored per assessment.

## Out of scope v1
Admin roles, authenticated crawling, price estimates. (Public lead flow, admin accounts and optional JS rendering were added in 0.3.0 from the plan document: see `docs/PLAN_COMPLIANCE.md`.)
