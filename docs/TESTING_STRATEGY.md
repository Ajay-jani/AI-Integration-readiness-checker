# Testing strategy

| Layer | Tool | Location | What |
|---|---|---|---|
| Unit | vitest | `tests/*.test.ts` | URL guard & IP ranges, safe fetch limits, crawler (mock fetcher), extraction, detection rules & aggregation, misleading signals, grounding, rubric/feasibility, LLM retry & confidential block |
| Benchmark | tsx | `scripts/eval-detection.ts` | precision/recall over labelled cases; fails below 95% |
| End to end | Playwright (system Chrome) | `e2e/smoke.spec.ts` | real form → SSRF error shown → real crawl → summary → full report → every evidence chip resolves to an appendix row → mobile viewport |
| Manual CLI | tsx | `npm run assess -- <url>` | full pipeline from the terminal, prints stages/findings |

## Run
```
npm run typecheck && npm run lint && npm test && npm run eval:detect
npm run dev   # then, in another terminal:
E2E_BASE_URL=http://localhost:3000 npx playwright test
```

## Rules
- Every new detection rule ships with a fixture case (present + a misleading-absent case where relevant).
- Every bug found in a real assessment becomes a regression test (e.g. "CMS assets on another host" test).
- LLM code is tested with fake providers — never with live keys in CI.

## Latest results (2026-12-21)
typecheck ✓ · lint ✓ (0 warnings) · unit **63/63** ✓ · benchmark 100%/100% (6 synthetic cases) · e2e smoke 1/1 ✓ ·
`next build` ✓.
