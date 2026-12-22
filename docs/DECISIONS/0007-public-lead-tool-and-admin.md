# ADR 0007 - Public lead-generation tool with admin accounts; optional headless rendering

Date: 2026-12-21 · Status: accepted · Supersedes ADR 0004 (shared access token) · Partly supersedes ADR 0003 (no JS execution)

## Context
The Encircle plan document defines the tool as a public page on the Encircle website: a visitor enters a URL, sees a
score, leaves name + email (with consent) and gets a full audit by email; the team follows up from an admin panel. The
previous build was an internal tool behind one shared token, and first-time users could not tell where to start.

## Decision
1. **Two areas.** `/` + `/scan/[id]` are public and guided by a 3-step stepper (Scan → Your details → Your report).
   Everything technical (16-section report, evidence appendix, internal scans, methodology) moved to `/admin`.
2. **Admin accounts** replace the shared token: `admins` table, scrypt password hashes, HMAC-signed httpOnly session cookie
   (7 days), checked in `proxy.ts` *and* in every admin page/route (`requireAdmin`). First admin is bootstrapped from
   `ADMIN_USERNAME` / `ADMIN_PASSWORD`, which stay the source of truth for it (0.8.3); more via `npm run admin:create`.
3. **Leads** are stored with the exact consent wording and time. The report is "held" (cards hidden) until the lead step.
4. **Per-visitor rate limit** on a salted SHA-256 of the IP (the IP itself is never stored), plus the global daily cap.
5. **Optional Chromium** (`playwright-core`) for (a) the audit PDF and (b) rendering client-rendered shells. Rendering keeps
   ADR 0003's guarantee that the scanner never reaches a non-public address: every browser request is intercepted and
   fetched by `safeFetch`; the browser itself has a dead proxy; websockets, service workers, non-GET requests, media and
   downloads are blocked. Where Chromium is missing (Vercel Hobby) both features fall back gracefully.

## Consequences
- The tool now handles personal data (name, email) → privacy notice at `/privacy`, deletion on request (manual for now).
- Running JavaScript from scanned sites inside Chromium is a new attack surface (browser exploits). Mitigations above;
  residual risk accepted for an optional feature. Set `BROWSER=off` to disable it entirely.
- `X-Forwarded-For` is trusted for the rate limit. Correct on Vercel and behind a reverse proxy that overwrites it;
  a directly exposed Docker container should sit behind such a proxy.
