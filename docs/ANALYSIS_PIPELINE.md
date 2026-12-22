# Analysis pipeline

| # | Stage | AI? | Output | Skips / fails when |
|---|---|---|---|---|
| 1 | discover | no | pages, evidence (text, headings, forms, JSON-LD, nav, robots, sitemap) | homepage unreachable → **assessment failed** |
| 2 | detect | no | technology + capability findings with certainty | - |
| 3 | business | yes | cited business profile, open questions | no provider → skipped |
| 4 | opportunities | yes | catalogue opportunities + rejections | no profile / insufficient evidence → skipped |
| 5 | score | no | priority score, feasibility, rank | no opportunities → skipped |
| 6 | report | optional | narrative (model, number-checked) or deterministic | never fails; falls back |

## 1. Discover (`crawler.ts`)
Homepage first → robots.txt (respected; crawl-delay ≤ 2 s) → sitemap(s) → frontier ordered by page-type priority
(pricing, services, products, contact, support, docs, about first; blog posts capped at 3, product pages at 5).
Tracking parameters are dropped; same-site only. Each fetch: DNS-checked, ≤3 MB, ≤15 s, ≤5 re-validated redirects,
text content types only. JavaScript is **not** executed (ADR 0003).

## 2. Detect (`detect/engine.ts`, `rules.ts`)
Patterns over headers, cookie names, script URLs, linked URLs, meta tags and HTML (JS-global patterns only match inside
inline `<script>` code, so prose mentioning e.g. `Shopify.theme` does not count). Aggregation rules:
decisive → confirmed 0.95 · ≥2 distinct strong → confirmed 0.9 · 1 strong → inferred 0.75 · weak → possible ·
all signals on another host → possible ≤0.4 · implications (WooCommerce ⇒ WordPress) → inferred 0.7.

## 3. Business (`intel/prompts.ts`, `grounding.ts`)
Evidence pack (≤60k chars, prioritised by page type) + verified findings → structured JSON (zod schema). Each claim must
cite E-refs; grounding drops claims with no/invalid refs and flags weak lexical overlap. Invalid JSON → retried with
the validation error (≤3 attempts).

## 4. Opportunities
Model may only use catalogue categories, must cite evidence, rate 8 criteria low/medium/high with reasons, list
dependencies/open questions, and explain rejected categories. Opportunities without valid evidence are discarded.

## 5. Score (`scoring/rubric.ts`)
Ratings → points; deterministic adjustments (e.g. data readiness capped when no supporting content observed; integration
complexity lowered when a documented integration surface is confirmed) → weighted score → feasibility rules → ranking
(feasibility class first, then score).

## 6. Report
Model writes key message, executive summary, next steps from verified data only. Any number in the prose not present in
the data → narrative rejected, deterministic summary used instead (reason recorded).
