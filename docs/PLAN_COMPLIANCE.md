# Plan compliance - "Encircle AI Tool Plan" (Dec 2026)

Maps every requirement in the plan document to where it is implemented and how it was checked.
Status: ✅ done and tested · 🟡 done, not testable here (needs an external service) · ⚪ intentional difference.

## §1 Inputs
| Plan requirement | Implementation | Status |
|---|---|---|
| Step 1: website address | Landing hero form `src/app/(public)/scan-form.tsx` → `startScan` action | ✅ e2e |
| Optional business type | Select, `BUSINESS_TYPES` in `src/lib/intel/objectives.ts`; stored on the assessment and as `user_context` evidence | ✅ e2e |
| Optional main objective (product discovery, customer support, smarter search, internal & operations efficiency) | `OBJECTIVES`; boosts matching catalogue categories in the local analyst and orders feature cards ("Matches your goal") | ✅ unit + e2e |
| Step 2 after the scan: name, email, consent to contact + store | ⚪ Below the open report since 0.9.0 (management feedback, 23 Dec 2026): `LeadForm`, for the PDF and a demo; exact consent text stored with timestamp (`leads.consent_text`, `consent_at`) | ✅ unit + e2e |
| Details saved for follow-up, full audit sent by email | `leads` table; `deliverAudit` in `after()` → Nodemailer with PDF attached | ✅ saving · ⏸ email paused by choice (logic ready; fill 3 SMTP lines to switch on); visitors download the PDF |

## §2 Result
| Plan requirement | Implementation | Status |
|---|---|---|
| On-screen report + full audit PDF by email | Step 3 of `/scan/[id]`; `/scan/[id]/pdf`: Chromium `page.pdf` where available, otherwise the pure-JS writer `src/lib/report/pdf-lite.ts` (works on Vercel free) | ✅ both PDF paths generated and checked |
| Integration Readiness Score /100 (APIs, webhooks, embeddable components, no core rewrite) | `src/lib/scoring/readiness.ts` (`readiness@1.0.0`): 5 fixed-rule components (30+20+15+20+15), each with reasons and evidence refs | ✅ unit (deterministic, sum = score) |
| Detected tech & signals: platform/framework, chat & support widgets, search & form flows, structured data & sitemaps | `buildSignals` → 4 groups, found / not found, certainty shown when not confirmed | ✅ unit + e2e |
| 3–4 feature cards: what it does, how it plugs in without a rebuild, business value; quick plug-ins first | `src/lib/report/feature-cards.ts` (max 4, effort → objective → feasibility → priority); AI aims for 3–4, rule-based top-up below 3 | ✅ unit + real scans (4 on a Shopify store; a small site with less evidence shows 2–3, never padded) |
| "Request a Live Prototype / Integration Walkthrough" sends address + findings to the team | `WalkthroughButton` → `requestWalkthrough` (idempotent, emails `NOTIFY_EMAIL`, visible in admin) | ✅ e2e (🟡 email needs SMTP) |
| Example: Shopify skincare → 76/100, shopping assistant, support chatbot, catalogue & schema enrichment | Shown as a labelled example on the landing page; local analyst titles: "Skin-type & routine shopping assistant", "Product & order support chatbot…", "Catalogue & schema enrichment…" | ✅ |
| Never behind login, back end, code, DB, private addresses | Passive crawler + `safeFetch` (public IPs, ports 80/443, redirects re-checked) | ✅ e2e (127.0.0.1 rejected) |
| "Findings are likely opportunities, not a full audit" | On landing, report, PDF and email | ✅ |

## §3 Technology
| Plan requirement | Implementation | Status |
|---|---|---|
| Next.js 16 / React 19 | As built | ✅ |
| Docker Compose, any host | `Dockerfile` (Playwright base image, Chromium included), `docker-compose.yml` (Postgres 17 + app) | 🟡 written, not run (Docker daemon was off on this machine) |
| Cheerio + optional Playwright Chromium for JS-built sites | `src/lib/sources/website/render.ts`: only for client-rendered shells, max 5 pages, all requests fetched through `safeFetch`, dead proxy, no websockets/service workers | ✅ typecheck/build; ⚪ live JS-site run not in e2e |
| Own rules for signals | `detect-rules@2026.12.1` + readiness rules | ✅ eval 100%/100% (synthetic) |
| AI: Claude default, Gemini or OpenRouter (Haiku) | Claude first when a paid key is set; otherwise free models divided per step (Gemini Lite for the business, Gemini 4 Hydrogen and backups, Groq, OpenRouter for the ideas) → built-in analyst. Quota/error/slow → next provider in the same scan. AI only drafts the recommendations (`AI_STAGES`); the rest is code | ✅ chain unit-tested; live free keys verified (Gemini, OpenRouter, Groq); real scans: Shopify store 80/100 with 4 AI ideas |
| Verification drops AI features not tied to a signal or page | `grounding.ts` + feature cards require evidence refs and a connection method | ✅ unit |
| Postgres: leads, held reports, admin accounts | `leads`, `admins`, `assessments.readiness`; migration `drizzle/0001_public_tool.sql` | ✅ e2e on PGlite |
| Nodemailer + SMTP; Playwright for the PDF | `src/lib/notify/email.ts`; `src/lib/report/pdf.ts` (Chromium) → `pdf-lite.ts` (no browser) | ✅ PDF · 🟡 SMTP (free Gmail app password; `npm run check:setup`) |
| Per-IP rate limit, default 5 scans/hour/visitor | Salted IP hash, `SCANS_PER_HOUR_PER_VISITOR` in `createAssessment` | ✅ unit (hashing) |
| Admin panel | `/admin` (sign-in, leads & scans table, full technical report, internal scan, methodology) | ✅ e2e |

## §5 Accuracy
| Plan requirement | Implementation | Status |
|---|---|---|
| Facts by code; score from fixed rules | Detection engine + `readiness.ts` + `rubric.ts`; the model never outputs a shown number | ✅ |
| Every AI idea points to a signal/page and says how it connects (API/webhook/embed), or is dropped | Required `connection` field (prompt `opportunities@1.1.0`, `catalogue@2026.12.2` defaults) + grounding + card filter | ✅ unit |
| Website text untrusted | Escaped in prompts, React text only, audit HTML escaped | ✅ unit (XSS test) |
| Safe fetching: re-check redirects, ports 80/443 | `safeFetch` | ✅ existing tests |
| Passive scan | GET only; renderer aborts non-GET | ✅ |
| Clear labels: automated check vs AI | "Automated check · fixed rules" on score/signals; cards "AI suggestion" or "Rule-based suggestion" | ✅ e2e |
| Tests: guard, detection, scoring, verification | 101 unit tests + detection benchmark + e2e | ✅ |

## Intentional differences
- **Free AI instead of Claude by default.** The plan names Claude as the default; the free setup uses Gemini → OpenRouter →
  Groq free tiers, with Claude only if a paid key is added, and the built-in rule-based analyst as the last resort (ADR 0008).
- **AI for understanding the business and for recommendations** (`AI_STAGES`), always checked against the sources.
  Technology, scores and report wording are code, so they never depend on a model.
- **Free setup (Vercel Hobby + Neon free + Gemini free + Gmail):** everything works except JS rendering, which needs
  Chromium (plan: "optional"). The PDF is built in pure JavaScript there. Docker adds Chromium.
- **Report before the details.** The plan holds the report until name and email are given. Management asked on 23 Dec 2026 to
  show the result first, so score and ideas are open and only the PDF and the demo need details.
