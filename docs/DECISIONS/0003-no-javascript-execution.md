# ADR 0003 — The crawler reads HTML; it does not run the site's JavaScript (v1)

**Status:** accepted (2026-12-21) · partly superseded by ADR 0007 (optional headless rendering through safeFetch)

## In plain words
The tool downloads each page the way a search engine's first pass does and reads the HTML. It does **not** open the page
in a real browser, so code on the client's site never runs on our servers.

## Why
- **Security:** running unknown JavaScript server-side is the riskiest thing a crawler can do (SSRF via the browser,
  exploits, crypto-miners). Plain HTTP fetches can be fully guarded (ADR in SECURITY_MODEL).
- **Cost & limits:** a headless browser does not fit comfortably in free serverless limits.
- **Enough evidence for most sites:** WordPress, Shopify, Webflow, most Next.js/Nuxt sites (server-rendered) put their
  content and fingerprints in the HTML.

## Trade-off
Sites that build everything in the browser (pure single-page apps) yield less text. The tool detects this
(`clientRenderedShell` signal → "Limited public evidence" capability), lowers sufficiency, and says so in the report
rather than guessing.

## Later
Optional sandboxed renderer (isolated browser service with network egress rules) for client-rendered sites.
