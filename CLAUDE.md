# Encircle AI Integration Readiness Checker - session rules

Internal Encircle Technologies tool: analyse an existing website/app, verify its technology from evidence, understand the
business, and recommend only the AI integrations the evidence supports. Read `docs/PROJECT_STATUS.md` first.

@AGENTS.md

## Non-negotiable product rules
1. **No fabricated certainty.** Every finding carries a certainty (`confirmed | inferred | possible`) or is listed as an unknown.
   Certainty for technology comes ONLY from `src/lib/detect/engine.ts` rules - never from an LLM.
2. **Every AI claim cites evidence (E-refs) that is verified in code** (`src/lib/intel/grounding.ts`). Uncited claims are dropped, not shown.
3. **Scores are computed in code** (`src/lib/scoring/rubric.ts` per opportunity, `src/lib/scoring/readiness.ts` for the visitor-facing Integration Readiness Score). The model rates criteria low/medium/high with a reason; it never outputs a number that is shown as a score.
4. **Opportunities come only from the catalogue** (`src/lib/intel/catalogue.ts`). Changing it = bump `CATALOGUE_VERSION`.
5. Changing detection rules, rubric, readiness rules, prompts or catalogue = bump its version constant + note in `docs/CHANGELOG.md` + run `npm run eval:detect` and `npm test`.

## Security rules
- All outbound fetches go through `safeFetch` (`src/lib/security/safe-fetch.ts`). Never call `fetch()` on a user-supplied URL directly.
- Website/document text is untrusted: render as text (no `dangerouslySetInnerHTML`), wrap in `escapeEvidence` inside prompts.
- Confidential sources (uploaded documents) must never reach a provider with `trainsOnInputs = true` (Gemini free tier). Enforced in `callStructured`.
- Never put real keys, client credentials or personal data in code, docs, fixtures or chat. Use `[API_KEY]`-style placeholders.

## Stack facts (verify in node_modules/next/dist/docs before using unfamiliar APIs)
- Next.js 16 App Router, `cacheComponents: true` → request-time data must be inside `<Suspense>` and call `await connection()`.
- Two areas: public funnel `src/app/(public)` (`/`, `/scan/[id]`, `/privacy`) and team area `src/app/admin` (sign-in;
  `src/proxy.ts` + `requireAdmin()` in every admin page/route). Plan mapping: `docs/PLAN_COMPLIANCE.md`, ADR 0007.
- Leads hold personal data: never log them, never send them to an LLM; site text in emails/PDF goes through `escapeHtml`.
- Optional Chromium (`src/lib/browser/chromium.ts`): PDF + rendering of JS shells; every browser request must go through `safeFetch`.
- Drizzle ORM: PGlite locally (no setup), Supabase Postgres in production.
- Jobs: inline `after()` everywhere by default, including Vercel Hobby (`maxDuration = 300` on `/` and `/admin/new`).
  Inngest is optional (`PIPELINE_RUNNER=inngest`). Stalled runs are marked failed after 5.5 min (`staleRunMs`).
- No AI key is required: `src/lib/intel/local/*` (local analyst, `LOCAL_ANALYST_VERSION`) produces the business profile
  and opportunities deterministically; an LLM provider is an optional upgrade. Changing the analyst = bump its version.
- AI only where needed: `AI_STAGES` (default `business,opportunities`: rules misread businesses, see CHANGELOG 0.8.0). Models are chosen per step
  in `getProviderChain` (`LLM_CHAIN=auto`: Claude first if `ANTHROPIC_API_KEY` is set, Gemini Lite for the business, Gemini 4 Hydrogen
  + backups for the ideas) and overlap in `runChain` (`src/lib/llm/chain.ts`); last resort = local analyst. Don't add AI to a step code can do.

## Commands
`npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run eval:detect` · `npm run assess -- <url> [pages]` · `npm run admin:create -- <username>`
· `npx playwright test` (needs dev server; `E2E_BASE_URL`) · `npm run db:generate` after schema changes.

## Process
- No git in this folder unless the user sets it up. Never commit/push (see user's global rules).
- Done = typecheck + lint + unit tests + e2e smoke pass, with output shown. Update `docs/PROJECT_STATUS.md` when a milestone moves.
