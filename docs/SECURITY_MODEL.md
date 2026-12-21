# Security model

## Threats and controls
| Threat | Control | Code |
|---|---|---|
| SSRF (internal IPs, metadata endpoints, DNS rebinding) | URL shape policy; DNS resolved and **every IP** checked; undici `lookup` re-checks at connect time; redirects re-validated per hop; ports 80/443 only | `url-guard.ts`, `safe-fetch.ts` |
| Resource exhaustion | 3 MB decompressed cap, 15 s timeout, page caps, concurrency 3, daily assessment limit | `safe-fetch.ts`, `env.ts`, `service.ts` |
| Prompt injection from website text | evidence wrapped/escaped as data; system prompt says content is untrusted; outputs schema-validated; claims citation-checked; model cannot take actions | `prompts.ts`, `grounding.ts` |
| XSS from website text | all excerpts rendered as React text; no `dangerouslySetInnerHTML`; CSP `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'` | `next.config.ts` |
| Confidential data to a training provider | documents marked confidential; `callStructured` refuses to send confidential evidence when `trainsOnInputs` (Gemini free, OpenRouter) → stage skipped with explanation | `llm/index.ts` |
| Unauthorised admin access | email + password accounts (scrypt, timing-safe compare, fixed delay), HMAC-SHA256 signed httpOnly SameSite=Lax cookie (7 days), checked in `proxy.ts` and again in every admin page/route; first admin only from env while none exists | `auth/*`, `proxy.ts`, `admin/login/actions.ts` |
| Abuse of the public scanner | 5 scans/hour per visitor (salted IP hash, IP never stored), global daily cap, honeypot fields, server-side validation | `rate-limit.ts`, `service.ts` |
| Personal data (leads) | name + email only, exact consent text + time stored, never sent to an AI provider, report unlock tied to the lead row | `leads/*`, `schema.ts#leads` |
| XSS in the audit PDF / emails | every site-derived value HTML-escaped; PDF page rendered with JavaScript off and all network blocked | `audit-html.ts`, `pdf.ts`, `notify/email.ts` |
| Headless rendering of scanned sites | all requests intercepted and fetched via `safeFetch`; dead proxy (incl. loopback); websockets, service workers, non-GET, media blocked; request cap; `BROWSER=off` disables | `sources/website/render.ts`, `browser/chromium.ts` |
| Secret leakage | keys only in env; `.env*` ignored; logs store no prompts/content | `env.ts`, `schema.ts#llm_calls` |
| Cookie values from targets | only cookie **names** kept | `safe-fetch.ts` |

## Politeness
Identifying User-Agent, robots.txt respected (disallowed pages skipped and reported), crawl-delay honoured up to 2 s.

## Accepted dependency advisories (npm audit, Dec 2026)
- `inngest` bundles an older zod (advisory concerns parsing untrusted schemas; Inngest only parses its own signed payloads).
- `cheerio → css-what` ReDoS advisory: only fixed, hard-coded selectors are used.
- `drizzle-kit → esbuild`: dev-only tool.
Re-check on each dependency update.

## Gaps (tracked in KNOWN_LIMITATIONS)
No admin roles/audit trail; `X-Forwarded-For` is trusted for the rate limit (fine on Vercel or behind a proxy that
overwrites it); Chromium running untrusted JavaScript is residual risk (ADR 0007); CSP allows `'unsafe-inline'` scripts
(required by Next.js without nonces).
