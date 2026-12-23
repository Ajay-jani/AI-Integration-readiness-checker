# Known limitations (honest list)

## Accuracy
1. **Detection benchmark is synthetic** (6 hand-built cases). Real-site accuracy is not yet measured (milestone M4).
2. **The default analyst is rule-based, not an LLM** (`local-analyst@1.0.0`). It reads industry cues, structured data,
   service pages and key phrases and writes from templates, so wording is plainer and nuance is lower than a good LLM.
   Unusual businesses can be put in the wrong industry, and offerings can include a stray heading. Every claim still cites
   evidence. The optional AI stages have not been run against a live model here.
3. **JavaScript rendering is optional** (ADR 0007): only where Chromium exists (Docker, local Chrome), max 5 pages per scan.
   On Vercel Hobby client-rendered sites still yield thin evidence; the score marks it. Not yet tested on a real JS-only site.
4. **Grounding is lexical**: it verifies a citation exists and shares words with the claim - not that the claim is true.
   Weak claims are flagged, not removed.
5. Only public pages; nothing about back-office systems, data quality or internal processes can be confirmed.
6. Header/meta-only detections are spoofable and labelled as such; assets on other hosts are capped at "possible".

## Platform / cost
7. **Vercel Hobby is free but non-commercial** under Vercel's terms, and limits a function to 300 s. The inline runner
   fits (crawl budget 200 s; analysis a few seconds). Very slow sites may hit the limit; the run is then marked failed
   after 5.5 minutes and shows the score if it was ready.
8. **Gemini free tier may use inputs for training.** Only public website content is sent; confidential documents are
   blocked automatically. For client-confidential work use `GEMINI_TIER=paid` or Claude.
9. Free-tier rate limits (Gemini, Inngest 50k executions/month, Supabase pausing) can slow or delay assessments.

## Product
10. Admin accounts have no roles, password reset or audit trail yet (reset with `npm run admin:create`). Lead deletion
    on request is manual (database). The privacy notice is a plain-language draft: have it reviewed before launch.
10a. Email needs an SMTP account (free: Gmail app password, about 500 emails/day); without one, emails are recorded as "skipped" and leads are only visible in `/admin`.
10b. The readiness score is a new fixed-rule model (`readiness@1.0.0`), not yet calibrated against real client sites.
10c. Docker files are written but the image was not built on this machine.
10d. The built-in PDF writer (used on Vercel) uses standard PDF fonts: characters outside Western European scripts
     (e.g. Hindi, Japanese, emoji) from a scanned site are replaced with "?". The on-screen report shows them correctly.
10e. Free AI tiers have daily limits that change without notice. As of Dec 2026: Gemini (per model, per day), OpenRouter
     about 50 free requests/day without credit, Groq about 100 requests/day per model. A scan uses one request per step
     when the first model answers, more when models are busy. Gemini 4 Hydrogen allows 20 a day: after about 20 scans the ideas
     come from lighter models and are less specific, until the quota resets (midnight Pacific time).
     When all are used up, scans continue with the rule-based analyst (labelled "Rule-based suggestion").
10f. OpenRouter's free model list changes often; `OPENROUTER_MODEL=auto` re-reads it hourly. If OpenRouter returns
     "No endpoints found matching your data policy", allow free models in https://openrouter.ai/settings/privacy .
10g. Email is paused until SMTP is filled in; visitors download the PDF and the team sees leads in /admin.
11. Inputs: URL + pasted text only. File upload (PDF/DOCX), app-store and API-spec sources not built yet.
12. No cost/price estimates - relative sizing only, by design.
13. No re-run/compare between assessments of the same site yet.

## Security
14. Accepted npm audit advisories in indirect/dev dependencies (see SECURITY_MODEL).
15. CSP allows inline scripts (Next.js without nonces).

## Large websites
- At most 50 pages are read, whatever the size of the site. "Not seen" therefore never means "does not exist".
- The site size comes from the site's own sitemap, which can be out of date. Compressed sitemaps (.xml.gz) are not read.
- Some sites limit or block automated visits (HTTP 403/429). We stop and say so; we never try to get around it. The same site can
  answer one server and refuse another, so a local test can differ from the live tool.
