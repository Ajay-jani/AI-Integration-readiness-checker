# Project status - 2026-12-23

**Milestone:** the plan document ("Encircle AI Tool Plan") is implemented: a public lead-generation tool with a guided
3-step flow, an Integration Readiness Score, 3–4 feature cards, lead capture with consent, audit PDF + email, walkthrough
requests and an admin panel. Requirement-by-requirement status: `docs/PLAN_COMPLIANCE.md`.

**Team area (0.7.0, not deployed yet):** one page per scan with five tabs; code in `src/components/scan/`, wording and
source grouping in `src/lib/report/brief.ts`, styling in `src/app/tool.css` (scoped to `.tool`, no hover movement).

**0.10.0 (local, not committed or deployed):** free AI keys share the work, Claude slot ready (ADR 0008). To check when the
Hydrogen quota is back: idea quality and time with the best free model in a full scan. Claude is tested only with simulated replies.

**0.9.0 (local, not committed or deployed):** management feedback of 23 Dec 2026, see the changelog. Gold on light backgrounds is now `#b87e00`.

## Live on Vercel (staging) - verified 2026-12-21
- https://ai-integration-readiness-checker.vercel.app · push to `main` on GitHub = automatic production deploy (~1–2 min).
- Neon free database connected (`DATABASE_URL`). Fix shipped: `outputFileTracingIncludes` ships `drizzle/` migrations
  with every function (without it every DB call failed with "Can't find meta/_journal.json file").
- Playwright e2e 2/2 against production, including a real admin sign-in.
- Free-tier protection: `DAILY_ASSESSMENT_LIMIT=50`, `BROWSER=off` (no Chromium on Hobby), 5 scans/hour/visitor.
- Housekeeping (`src/lib/pipeline/housekeeping.ts`): public scans without a lead are deleted after 14 days, failed
  scans after 7; leads and team scans are kept. Admin: select scans, move them to the trash
  (`/admin/trash`) or delete them forever (test data, deletion requests: use "Delete forever", the trash keeps the data).
- Vercel settings are stored as Secret (not readable back). Hobby keeps runtime logs for 30 minutes only.
- To change the admin username or password: edit `ADMIN_USERNAME` / `ADMIN_PASSWORD` (12+ characters) in Vercel,
  redeploy, then sign in with the new values once. That updates the saved account; the old values stop working.

## Verified today
- `npm run typecheck` ✓ · `npm run lint` ✓ · `npm test` 101/101 ✓ · `npm run eval:detect` 100%/100% (synthetic) ✓ · `next build` ✓
- Playwright e2e ✓ against a production build (`next start`, fresh PGlite DB): landing → field errors (empty, 127.0.0.1)
  → real scan of encircle-ai.vercel.app → score preview → consent required → report → walkthrough request → printable
  audit → mobile 390 px without horizontal scroll; admin: wrong password rejected, sign-in, leads table.
- Audit PDF generated with local Chrome (`BROWSER_CHANNEL=chrome`): valid 255 KB PDF.

## Not verified
- Email delivery (paused by choice) · Docker image build (Docker daemon was off) · JS rendering on a real
  client-rendered site · Gemini Flash under normal load (it was overloaded during testing; the chain covered it) · Supabase + Vercel deployment · real-site accuracy benchmark.

## Run locally
```
cp .env.example .env.local      # works as-is: no AI key needed
npm install
npm run dev                      # http://localhost:3000 (public tool) · /admin (team)
```
Local admin sign-in: set `ADMIN_USERNAME` and `ADMIN_PASSWORD` (12+ chars) in `.env.local`, restart, sign in at `/admin`.
Local PDF: `BROWSER_CHANNEL=chrome` uses your installed Chrome.

## Production - all free (Vercel Hobby + Neon free + free AI chain; email paused)
1. Push the code to a private GitHub repository.
2. vercel.com → Add New → Project → import the repository → Deploy.
3. Project → Storage → Create Database → Neon (free) → connect to the project. This sets `DATABASE_URL`.
4. Project → Settings → Environment Variables → paste the contents of `.env.local` (without `BROWSER_CHANNEL`).
   Needed: `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`; optional: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`,
   `GROQ_API_KEY` (any subset; none = rule-based analyst), SMTP lines (empty = email paused).
5. Redeploy. Tables are created on the first request. Sign in at `/admin/login` with `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

On Vercel free there is no Chromium: the PDF is built in pure JavaScript and JS-built sites are read without rendering.
Vercel's Hobby plan is meant for non-commercial use; move to Pro (or Docker on any host) if Vercel asks.

## Production - Docker (adds Chromium: browser-printed PDF + JS rendering)
Fill `.env` from `.env.example` (+ `POSTGRES_PASSWORD`) → `docker compose up -d --build`, behind an HTTPS reverse proxy.
