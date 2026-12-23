# Changelog

## 0.11.0 - 2026-12-23 - large websites: better pages, honest counts
### Changed
- Up to 50 pages (was 25; `CRAWL_MAX_PAGES`). Pages 26-50 are only read when the site answers quickly (75 s), so the AI ideas keep
  their time. The picker (`PagePicker`) reads a few pages of every kind and avoids pages built from the same template.
- The whole sitemap is read (30 files, 20,000 addresses, 20 s). If part is missing, the count is shown as "at least".
- Reports say "We read 50 key pages out of about 2,600" and "not seen on the pages we read" instead of "not found".
- An idea for a chat assistant builds on the chat the site already has (`existing-tools.ts`, checked in code; `opportunities@1.5.0`).
- Versions: `detect-rules@2026.12.3`, `readiness@1.1.1` (wording only, same points), `local-analyst@1.1.2`.
### Fixed
- A site that refuses our scanner (401/403/429 or Cloudflare's check page) gets its own message instead of "almost no text". Refused
  pages are no longer listed as broken links; after 6 refusals in a row we stop, and after a 429 we read more slowly.
- A CMS seen on one section only (for example WordPress under /locations) is "possible", not the confirmed platform.
- "Content rendered by JavaScript" is no longer shown, or accepted from a model, as a reason for an idea.
- `/about/faq`, `/about/contact-us` and `/frequently-asked-questions` are recognised as help and contact pages.
- PDF: the closing box no longer sits alone on an almost empty last page.
### Measured (rule-based, old 25 pages -> new, up to 50)
- mrrooter.com 46 -> 57 (help pages and blog were missed before) · kwikset.com 52 -> 55 · basecamp.com 45 -> 45 · our own site 51 -> 51.

## 0.10.0 - 2026-12-23 - free AI keys share the work, Claude slot ready
### Changed
- The AI work is divided (`getProviderChain(stage)`, `LLM_CHAIN=auto`): Gemini Lite models read the business; Gemini 4
  Hydrogen (about 20 free requests a day) is kept for the ideas, backed up by other Gemini models, Groq and OpenRouter.
- Models back each other up (`runChain`): when one is slow the next starts beside it; a busy strong model is asked again
  with a smaller request; two lighter answers are combined in code (`src/lib/intel/merge.ts`), shared ideas first.
- Claude goes first in every step as soon as `ANTHROPIC_API_KEY` is set (`claude-opus-5-6`); without a key it is left out.
- Gold words on light backgrounds are `#b87e00` (site, emails, PDF). Buttons, circles, lines and dark panels keep `#eda800`.
- A long website address in a page title gets smaller to stay on one line inside its wrapper (`fit-address.tsx`).
- `opportunities@1.4.0`: at most 4 ideas, shorter fields. A small request now samples every page (`evidence-budget.ts`).
- Words such as "triage" and "chatbot" are replaced in the text visitors read (`plain-words.ts`).
### Fixed
- Gemini 4 thinks at "high" by default, which often ran past our 60 s limit; it now uses "low".
- Every Gemini model refused our answer format at first ("too many states") and Groq rejected answers a few characters too
  long. Models now get the structure without length limits (`slim-schema.ts`); our code still applies the limits.
- Gemini's per-minute limit was treated as "daily quota used up", which paused a model for an hour.
- `gemini-4-helium` is now listed by Google as `gemini-helium`.
### Measured (same day, Hydrogen quota used up, Google overloaded)
- Same site: 193-241 s before (1 of 4 scans had AI ideas), 75 s after (1 scan, AI ideas). Two other sites: about 90 s, AI ideas.

## 0.9.0 - 2026-12-23 - management feedback: result first
### Changed
- The whole report, ideas included, is open without a name or email. Details are asked for below the ideas, for the PDF
  and a free demo (one form, two buttons). Steps are now Your website → Scan → Your report.
- The score shows during the scan, as soon as the pages are read; the AI ideas follow. `runDetect` saves it.
- Waiting time: "score usually within a minute, AI ideas in up to 5 minutes", with a note after 3 minutes. A stopped scan is
  recognised after 5.5 minutes (was 7) and shows the score with "the ideas did not finish".
- `readiness@1.1.0`: no score when all pages together have under 200 characters of readable text (it was about 12 out of 100).
- "Technical detail" is gone from the visitor's score; simpler words on the scan steps and buttons.
  `opportunities@1.3.2`: more words the AI must avoid in text for visitors (SKU, KB, CRM, chatbot, conversion...).
### Fixed
- `/api/assessments/:id/progress` and the scan page sent internal step messages (AI provider names and limits) to the
  browser, although they were not shown. Only a signed-in team member receives them now.
- Unexpected errors show "Something went wrong on our side. Please try again in a few minutes."
- The robot trap field is `display: none`, without a label (`src/components/honeypot.tsx`), so no screen reader meets it.

## 0.8.4 - 2026-12-22 - button hover as on the health checker
### Changed
- Gold buttons stay gold on hover with dark text and white lines on the edge (they turned black before). White buttons
  fill with gold from the pointer. Admin buttons use the same fill; "Delete forever" fills red.

## 0.8.3 - 2026-12-22 - admin signs in with a username
### Changed
- The admin sign-in asks for a username (an email address also works). `ADMIN_USERNAME` replaces `ADMIN_EMAIL`.
- Signing in with the settings' username and password renames the one saved account, so a changed username cannot lock
  the team out and the old one stops working. No database migration (`src/lib/auth/account.ts`).

## 0.8.2 - 2026-12-22 - tested as a visitor
### Changed
- Home: title on two lines; label above it and the circle animation removed. Header: white bar, logo and outlined
  button only, as on the brand site. The hand pointer is set once for everything clickable.
- Waiting time says 1 to 4 minutes (a live scan took 3 min 34 s).
### Fixed
- Each step of a scan starts at the top; before, the report opened in the middle and the score was missed.
- Address mistakes are explained in plain words, and the cursor returns to the field.
- Friendly "We can't find this page" for wrong or old links (public and admin).
- Phones: round step numbers, larger touch areas. "Start free scan" puts the cursor in the address field.

## 0.8.1 - 2026-12-22 - shorter banner, normal hyphens
### Changed
- Home banner: "See how AI-ready your website is"
- Long dashes are normal hyphens everywhere, also in AI-written and older saved text when it is shown. Quotes from a
  client's website stay exactly as written. Versions: `business@1.0.1`, `opportunities@1.3.1`, `catalogue@2026.12.3`,
  `local-analyst@1.1.1` (wording only; page descriptions are now cut by the known title instead of by the dash).

## 0.8.0 - 2026-12-22 - accuracy first
Measured on eight real websites. Keyword rules got the business wrong on 2 of the 7 that could be read (a project
management app was "Construction", a tour operator was "Education"); AI got both right.
### Changed
- AI also reads the business now (`AI_STAGES=business,opportunities`), with the same proof checks. The rules are the fallback.
- A busy strong model is asked again (up to twice, 15 s apart) before a weaker one is used.
- The public pages say 1 to 3 minutes, and the running step shows a clock.
### Fixed
- `detect-rules@2026.12.2`: booking systems (FareHarbor, Peek Pro, Rezdy, Bókun, Checkfront, Xola, Acuity, OpenTable,
  SevenRooms, Mindbody). Finding one proves the site takes bookings.
- `readiness@1.0.1`: a booking tool no longer earns points as a "form with webhooks".
- `local-analyst@1.1.0`: tours & activities added; two industries that fit equally are both named; donation pages are
  not listed as something the business sells. "/support-our-park" is no longer taken for a help page.

## 0.7.0 - 2026-12-22 - the team area is a working tool
### Changed
- A scan is one page with five tabs (Brief, Ideas, Website, Ask the client, Proof) instead of an overview plus a long
  report. The open tab and idea are in the address, so they can be shared. `/admin/scans/:id/report` redirects here.
- Brief: what to build first, what to sort out first, and all ideas in one comparison table. Each idea has a build sheet
  (what it reads → what AI does → where it goes in) and "Copy as a ticket". Questions can be copied in one click.
- Sources open in a side panel. The same source on many pages is shown once ("25 pages") instead of 25 times.
- Labels: Ready to build / Prepare first / Ask first / Leave for now (same rules as before).
- Slim top bar, denser scan list, no movement on hover in the team area. "Save as PDF" prints every tab.
### Fixed
- `local-analyst@1.0.2`: a form repeated on every page counts as one form ("25 forms" was one or two forms). It feeds the
  fit of the enquiry idea, so new scans can rank slightly differently. Saved scans keep their old text until rescanned.
- Source codes such as "(E1, E5)" no longer show inside sentences written by an AI service (team and visitor report).
- Websites on WordPress.com / WordPress VIP hosting (192.0.64.0 and up) were refused as "non-public address". Only the two
  reserved blocks, 192.0.0.0/24 and 192.0.2.0/24, are refused now.
- Looking up a website's address gives up after 8 seconds with a clear message instead of leaving "Starting…" on screen.
### Removed
- Reading-progress menu, black recommendation panel, idea distribution bar, big number boxes on the scan list.

## 0.6.4 - 2026-12-22 - public header without a menu
### Changed
- Public header: the "How it works" and "What you get" links and the phone menu are gone (the sections stay on the page).
  The button is now "Start free scan" with an icon and more padding. Admin keeps its menu.

## 0.6.3 - 2026-12-22 - shorter home page, tighter dropdown
### Changed
- Home: "Safe by design" section removed (the scan form still says we read public pages only); "What you get" has a new
  title; the example report has no empty band. Footer is one line: Encircle, "Talk to an expert", Privacy.
- Dropdown rows are closer together (42px on touch screens) with a slim gold scroll bar. Report: less space above the closing note.

## 0.6.2 - 2026-12-22 - brand dropdowns, menu on small screens
### Added
- `BrandSelect` replaces the browser's own dropdowns (business type, main objective, crawl depth): brand field, gold arrow
  and list; opens up or down depending on the room; full keyboard and screen-reader support.
- Menu button and panel under 1024px, public and admin (admin no longer scrolls sideways). The tool name shows on all
  screens from 340px.

## 0.6.1 - 2026-12-22 - header matches encircle-ai
### Changed
- Header: fully rounded bar, logo left, menu centred, button right. The tool name is one label beside the logo.
- Menu hover: dark pill with gold text and the rolling label, as on the brand site (it was only the roll, which looked
  like blinking). Same for keyboard focus and in admin.

## 0.6.0 - 2026-12-22 - select, trash and permanent delete in admin
### Added
- Leads & scans: tick websites, single scans or "Select all", then **Move to trash** (with Undo) or **Delete forever**.
  Scans hidden by a filter or search are never changed. New page `/admin/trash`: restore or delete, with approximate size.
- `assessments.trashed_at` (migration `0002_trash.sql`, one new nullable column; applied automatically on start).
- Delete forever removes the scan and every row attached to it, including the visitor's name and email (all tables cascade).
- Running scans cannot be trashed or deleted (stalled ones can). A visitor who leaves details or asks for a walkthrough
  on a trashed scan brings it back to the list. While in the trash, the visitor's report link still works.
### Changed
- The scan page's "Delete" button is now "Move to trash" / "Restore".
- Automatic clean-up periods are unchanged and also apply to scans in the trash.

## 0.5.4 - 2026-12-22 - type, colour, radius and spacing matched to encircle-ai
### Changed
- Values measured on the rendered brand site: ink `#1f1d26`, body `#5d5a6b`, lines `#e7e3da`; radii 10/14/18/22 and 24–36 for
  panels; titles 42/32 and 30/24; 80 px between public sections. PDF, printable audit and emails use the same text colours.
- One 9-step type scale replaces 32 one-off sizes; smallest text is 12 px and form fields are 16.5 px.
- Home page content is as wide as the report (1176 px); its section labels are the brand's white pills. Sign in is gold.
- Guard test `tests/brand-style.test.ts`.
### Fixed
- Idea cards: the priority bar touched the divider, and the label sat off to the right when it wrapped.

## 0.5.3 - 2026-12-22 - score breakdown can be sorted, brand hover
### Changed
- "How we worked out your score" lists the strongest part first (also in the PDF and printable audit) and is split into
  "Already working for you" and "Room to improve". A switch, "Strengths first" / "Needs work first", reorders it with a
  smooth move (`src/components/score-parts.tsx`). Each part shows how many points can still be gained.
- Card hover matches encircle-ai: 4px glide, gold edge, soft gold shadow. Filters and rows use the same timing.
- Leads totals have icon tiles.
### Fixed
- Hover jumped instead of gliding (the fade-in effect replaced its timing), and the gold edge and shadow never showed on
  cards using Tailwind border or shadow classes.

## 0.5.2 - 2026-12-22 - ring, number and heading share one colour
### Changed
- The score number and its heading use exactly the ring's colour (screen, admin, PDF, printable audit, emails). The 20
  colours are slightly deeper so that one colour also reads as large text; bright yellow is gone (orange to 59,
  yellow-green from 60, true green from 90). Small labels keep a darker shade.

## 0.5.1 - 2026-12-22 - closing call to action matches the website health checker
### Changed
- Last section of the visitor report: gold corner glow, dot pattern, label, larger title, and the button on the right with
  calendar and arrow icons (`.cta-panel` in `src/app/motion.css`). Heading, text and button wording are unchanged; only
  the small label is new. "Request sent" has the same style.

## 0.5.0 - 2026-12-22 - admin and full report redesigned for easy reading
### Changed (team)
- Full report: contents are an animated reading journey (`src/components/report-nav.tsx`): 5 chapters joined by a gold
  line that fills while scrolling, the current chapter opens by itself, a ring shows % read; on phones it is a floating
  button. All 16 sections have plain names and a solid brand-gold number.
- Cover shows the score ring and four fact tiles; "Summary" is now a bordered "Quick overview" button with an icon.
- Summary: recommendation, three facts and numbered next steps; the full paragraph is one click away.
- Business section: fact cards with icons; ranking and effort tables are cards with level bars.
- Sources: searchable cards with plain names (`src/components/evidence-explorer.tsx`) instead of a wide table; model and
  version codes are replaced by "How this report was made" (codes kept under "for developers").
- Leads & scans: totals, filters, search and one card per website (its scans and contacts together) instead of a table.
- "Methodology" is now "How it works" and "Internal scan" is "New scan"; the page is rewritten without jargon.
- Small labels use dark text with a solid #eda800 mark instead of brown text. Admin footer removed.
### Fixed
- Very tall cards (a scan with hundreds of sources) never appeared, because the reveal needed 12% of the card in view.
- Phone admin menu squashed its labels; keyboard focus outline in the menu was cut off; the label dot faded out.
- Printing includes collapsed parts and full source texts.

## 0.4.5 - 2026-12-22 - 20 clean score colours, no olive
### Changed
- Score colours are 20 fixed steps (`SCORE_COLORS` in `src/lib/report/plain.ts`) instead of a continuous mix: pure red
  below 30, orange in the 40s, yellow in the 50s, yellow-green in the 60s, light green in the 70s-80s, true green only
  from 90. Text uses a readable partner colour that skips olive. Same colours on ring, headings, bars, admin, PDF,
  printable audit and emails. Display only; scores are unchanged.

## 0.4.4 - 2026-12-21 - admin password follows the hosting settings
### Fixed
- Changing `ADMIN_PASSWORD` in Vercel had no effect: the setting was used only to create the first admin, after which
  the password lived in the database. Now signing in with exactly `ADMIN_EMAIL` + `ADMIN_PASSWORD` from the settings
  updates the stored password, so the old one stops working (`src/app/admin/login/actions.ts`; constant-time compare
  `sameSecret` in `src/lib/auth/password.ts`). Verified locally: old password -> change setting -> new works, old rejected.

## 0.4.3 - 2026-12-21 - one smooth score colour scale everywhere, brand gold titles
### Fixed
- Score colour is one smooth scale, red -> orange -> olive -> green -> deep green, mixed in OKLab between five anchor
  colours (`scoreColor` in `src/lib/report/plain.ts`, hex output). Every number is a step greener than the one
  before, so the ring visibly turns greener while it counts up; no flat bands, and no score comes closer to the brand
  gold (#eda800) than 0.12 in OKLab (tested).
- The same ring and colour everywhere: report, lead step, home example, and now the admin scan page (new "AI readiness
  score" card) and the admin scans list (score number coloured). PDF, printable audit and emails use the same hex.
- The band heading next to the ring ("Moderate readiness", …) uses the score's own colour, on screen, in the PDF and
  in the printable audit, so ring and heading match.
- All title accents use brand gold #eda800 (`.text-accent` now equals `.brand-gold`), including the website address
  on the scanning, "your scan is ready" and "couldn't scan" screens. The address sits on its own line, smaller, and
  may break anywhere, so a long address no longer pushes the centred title wider than the step list.
- Scanning step 5 reads "Calculating your AI readiness score", matching the rest of the site.

## 0.4.2 - 2026-12-21 - score ring colour per number, home page cards, brand gold
### Changed
- Title gold is solid logo gold #eda800 (as on encircle-ai "and in yours" and the health checker's `.ec-gold`), not a
  gradient; "AI" keeps encircle-ai's highlighter stroke. Same gold on the home section titles.
- Home page below the hero, compact but complete: How it works (3 cards), What you get (4 cards + the example report,
  whose ring counts up in score colours), Safe by design (dark strip with a "Scan my website" button, replacing the
  separate closing section). Cards follow the health checker (cream-to-white, #f1dfb5 border, number top-right,
  icon tile). "What you get" is back in the header.
- Card hover from encircle-ai, everywhere `card-lift` is used (home, report, admin): lifts 3px, gold edge, soft shadow;
  icon tiles tilt and warm; arrows nudge. Off under reduced motion.
- The score ring counts up from 0 and its arc and number take a distinct colour for every value they pass
  (`scoreColor` in `src/lib/report/plain.ts`): red through orange and amber to green, greener as the score rises;
  80+ is green, 90+ deep green. Same colour in the score-part bars, admin priority bars, PDF and printable audit.
- Removed the colour key (0–49 · 50–79 · 80–89 · 90–100) under the score, on screen and in the PDF.
- The ring is hidden until its count-up starts, so the final value never flashes first; reduced motion and no-JS show
  the final value and colour at once. Screen-reader label now reads "AI readiness score: N out of 100 (band)".

## 0.4.1 - 2026-12-21 - traffic-light score, one-screen home page
### Changed
- Score colours read like Google PageSpeed (`SCORE_SCALE` in `src/lib/report/plain.ts`): 0–49 red "Needs groundwork",
  50–79 orange "Moderate", 80–89 green "Good", 90–100 deep green "Very good". Used by the score ring, the score-part
  bars and their status words, admin priority bars, the PDF, the printable audit and the emails; a colour key sits
  under the score. Display only: the score itself and `readiness@1.0.0` are unchanged.
- Home page is a tool, not a landing page: the hero with the scan form is unchanged; "How it works", "What you get",
  "Safe by design" and the closing call to action are replaced by one compact strip (3 steps + trust line).
  "What you get" is removed from the header.
- Home title matches encircle-ai.vercel.app: Inter 800, -0.045em letter spacing, 1.04 line height, same sizes per
  screen width (66 / 54 / 30px caps), and the brand gold-to-sunset gradient on "AI" (with the highlighter stroke) and
  on "without a rebuild". Gradient animation stops under reduced motion.

## 0.4.0 - 2026-12-21 - plain-language report, readable UI, admin clean-up
### Changed (visitor-facing)
- Every visitor screen, the PDF and the printable audit use plain business English (`src/lib/report/plain.ts`):
  no "API", "webhook", "embeddable component", "REST" or code paths. Score parts have plain names, a status word
  (Strong / Partly there / Limited / Not found) and one sentence; the rule's own reason sits under "Technical detail".
- Report order: answer first ("at a glance": score, platform worded to its certainty, number of ideas, best place
  to start), then the ideas, then how the score was worked out, then what we found.
- Idea cards: What it does · What you gain · How we'd add it (plain, from the connection type) · "Why we suggest
  this", built from the cited evidence as readable reasons ("We found: Contact form", "Your Experiences page")
  instead of raw page text (`friendlyEvidence` in `src/lib/report/public.ts`). Labels: Quick win / Some setup /
  Bigger project; Added as a widget / Connects to your platform / Works in the background.
- The report no longer says "We're emailing the full audit" while email is switched off.
- Readability: section labels use the sans font at 12.5px (was 11.5px mono); website addresses are no longer mono;
  "Download PDF" has the same outlined button as the others, with an icon.
- Landing "What you get" rewritten, with an example laid out like the real report.
### Changed (team)
- Admin: E-codes replaced by one "N sources" link (codes on hover; full list kept in the full report's opportunity
  details); plain status labels (Ready now / Needs groundwork first / Needs a closer look); the technology card is a
  list (the table was cut off); "Evidence sufficiency" is "How sure we are"; outlined red Delete button.
- Deterministic summary wording is plain ("possible once a few basics are in place").
### Versions
- Prompt `opportunities@1.3.0`: title, proposedCapability and expectedBenefit must be plain business English;
  technical detail goes in the team-only fields.
- `local-analyst@1.0.1`: rule-based ideas rewritten in plain English; footer and legal links ("Terms of Service",
  "Proud Partner of…") are no longer taken as offerings; the business model is not repeated when the industry
  already says it.
- Unchanged: detection rules, rubric, readiness scoring, catalogue. `eval:detect` 100%/100%; tests 105/105.

## 0.3.4 - 2026-12-21 - newer free Gemini models, settings can't crash the site
### Changed
- Gemini chain: `gemini-4-hydrogen` first, then `GEMINI_FALLBACK_MODELS` = gemini-4-helium, gemini-3.5-flash,
  gemini-3.5-flash-lite, gemini-3.1-flash-lite (each has its own free quota on the same key). `GEMINI_LITE_MODEL` is
  replaced by `GEMINI_FALLBACK_MODELS`, and the chain step `gemini-lite` by `gemini-fallbacks` (old name still accepted).
  Tested with a free key: Hydrogen and the 3.x Flash models were overloaded (503), Helium answered, gemini-4-neon is
  paid only.
- An invalid setting (e.g. an `ADMIN_PASSWORD` shorter than 12 characters) is now ignored with a warning instead of
  crashing every page. The warning shows in `check:setup` and, while no admin exists, on the admin sign-in form. This
  was the cause of the admin errors.
- Over-long model text is trimmed to the schema's limits instead of rejecting the whole answer
  (`src/lib/llm/clip.ts`). Gemini 4 Helium's 650-character rationale used to throw away 4 good ideas.
- `.env.example` documents Claude as the optional paid last AI step before the rule-based analyst.

## 0.3.3 - 2026-12-21 - live free keys verified
### Changed
- Prompt `opportunities@1.2.0`: aims for 3–4 evidence-backed ideas in different categories, quick plug-ins first
  (plan §2). The rule against padding is unchanged.
- If fewer than 3 AI ideas pass verification, rule-based ideas for other categories are added, labelled "Rule-based
  suggestion", and dropped from "not recommended". The tool never pads without evidence.
- Gemini defaults are `gemini-3.5-flash`, then `gemini-3.5-flash-lite,gemini-3.1-flash-lite` (the old `-latest` aliases
  return 404 for new keys). When a model rejects the strict schema ("too many states"), the tool retries in plain JSON
  mode with the schema in the instructions.
- OpenRouter tries up to 4 free models one by one. Free models are often rate-limited at the source. It stops at once on
  the account's daily free quota, and skips tiny (<20B) models and models without JSON output.
- Each AI provider gets 60 s (was 90 s) before the chain moves on.
### Verified
- `check:setup` with live free keys: Gemini Flash-Lite ×2, OpenRouter and Groq answer. Gemini Flash was temporarily
  overloaded (503), and the chain moved on.
- Real scans: encircle-ai.vercel.app gave 3 ideas from Gemini Flash, none dropped. allbirds.com: Shopify confirmed,
  score 80/100, 4 ideas from Gemini Flash. Earlier run: 4 ideas via Groq after Gemini/OpenRouter failed.

## 0.3.2 - 2026-12-21 - free AI chain, AI only where needed, email paused
### Added
- **Free AI provider chain** (`src/lib/llm/chain.ts`, `LLM_CHAIN`): Gemini Flash → Gemini Flash-Lite (second free quota,
  same key) → OpenRouter free models → Groq free → Claude (paid, optional) → built-in rule-based analyst. Each provider
  gets one quick try. Daily quota → skipped for 60 min, rate limit → 2 min, wrong key → 30 min, so later scans don't wait.
- OpenAI-compatible adapter (`src/lib/llm/openai-compatible.ts`) for OpenRouter and Groq. It uses a strict JSON schema
  and falls back to JSON mode when a free model lacks it; Zod validates either way. With `OPENROUTER_MODEL=auto` the
  current `:free` models come from OpenRouter's public list.
- `npm run check:setup` makes one test call per AI key in the chain.
### Changed
- **AI only where it is needed** (`AI_STAGES`, default `opportunities`). Business understanding, detection, scores and
  report wording are code by default. AI drafts only the recommendations, and those still pass the same evidence checks.
  Free quotas last longer this way.
- Email is optional and paused by default. With an empty `SMTP_HOST`, leads are saved, shown in `/admin`, and visitors
  download the PDF. Page copy no longer promises an email when email is off. Brevo relay logins are never used as the sender address.
- Privacy notice lists Gemini, OpenRouter and Groq.
- `.env.example` is no longer hidden by `.gitignore`.
- Versions are unchanged: prompts, catalogue, rubric, rules and `local-analyst@1.0.0` stay the same. Only which step calls
  AI changed (recorded per report in `versions.aiStages`).

## 0.3.1 - 2026-12-21 - fully free setup
### Added
- Audit PDF without a browser (`src/lib/report/pdf-lite.ts`, pdf-lib): PDF download and email attachment now work on
  Vercel Hobby. Chromium is still used when available.
- `npm run check:setup`: checks admin settings, tests the AI key and the SMTP login (`-- --send` sends a test email).
### Changed
- AI stages run inside a time budget (inline runs finish within Vercel's 300 s), at most 2 attempts, and fall back to the
  rule-based analyst on any AI failure, quota/rate limit (10-minute cool-down), or when no AI idea passes verification.
- Email defaults for free Gmail: `SMTP_FROM` and `NOTIFY_EMAIL` default to `SMTP_USER`; report links use Vercel's
  production domain when `APP_URL` is empty.
- First-request migrations retry once (two serverless instances starting together); a failed DB start-up is not cached.
- Privacy notice names Gemini and its free-tier data use.

## 0.3.0 - 2026-12-21
Implements the "Encircle AI Tool Plan" document (mapping: `docs/PLAN_COMPLIANCE.md`, decision: ADR 0007).
### Added
- **Public lead-generation flow** with a 3-step stepper: landing page with the scan form (URL + optional business type and
  main objective) → live progress in plain language → score preview + lead step (name, email, explicit consent) →
  report. Privacy notice at `/privacy`.
- **Integration Readiness Score** `readiness@1.0.0` (`src/lib/scoring/readiness.ts`): 5 fixed-rule components summing to
  100, each with reasons and evidence refs; 4 visitor signal groups (platform, chat & support, search & forms, structured
  data & sitemaps).
- **3–4 feature cards** (`src/lib/report/feature-cards.ts`): what it does, how it plugs in (API / webhook / embeddable
  component), business value, quick plug-ins first, evidence quotes, "AI suggestion" vs "Rule-based suggestion" label.
- **Walkthrough request** button (sends the scan + findings to `NOTIFY_EMAIL`), **audit email** with PDF (Nodemailer +
  SMTP), **audit PDF** via headless Chromium with a printable HTML fallback.
- **Admin panel** `/admin`: email + password accounts (scrypt, signed session cookie), leads & scans table, full technical
  report, internal scan form, methodology. `npm run admin:create`.
- **Per-visitor rate limit** (5 scans/hour by default, salted IP hash) on top of the daily cap.
- **OpenRouter provider**; `LLM_PROVIDER=auto` (Claude → OpenRouter → Gemini → built-in analyst).
- **Optional JS rendering** of client-rendered pages with Chromium, every request fetched through `safeFetch`.
- **Docker**: `Dockerfile` (Playwright base image) and `docker-compose.yml` (Postgres + app). `DB_AUTO_MIGRATE`,
  `DATABASE_URL=pglite:<dir>`.
- Migration `drizzle/0001_public_tool.sql` (assessments columns, `leads`, `admins`).
### Changed
- `catalogue@2026.12.2`: `defaultConnection` per category. Prompt `opportunities@1.1.0`: required `connection` field.
- Local analyst: objective boost; plan-style titles for stores (shopping assistant by product type, product & order
  support chatbot, catalogue & schema enrichment).
- Internal pages moved from `/`, `/assessments/*`, `/methodology` to `/admin`, `/admin/scans/*`, `/admin/methodology`.
- `ACCESS_TOKEN` gate removed (replaced by admin accounts); `SESSION_SECRET` required in production.
- Blank values in env files are treated as unset.
### Tests
- 15 new unit tests (readiness, feature cards, session, passwords, OpenRouter, audit escaping, rate limit, lead
  validation); e2e rewritten for the public flow + admin sign-in.

## 0.2.0 - 2026-12-21
### Added
- **Local analyst `local-analyst@1.0.0`** (`src/lib/intel/local/`): no-API business understanding (name, industry from
  weighted cues + JSON-LD, business model rules, offerings, segments, journeys, operational signals, gaps) and
  catalogue-bounded opportunities with specific text, ratings and reasons. Cites existing evidence or verbatim page
  passages (new E-refs), then runs the same grounding checks as AI output. Default when no AI key is configured.
- Vercel Hobby support: `PIPELINE_RUNNER=inline` allowed in production; `maxDuration = 300` on the new-assessment page;
  stalled runs marked failed after 7 minutes. Inngest is now optional.
- Crawler: nav-label and service-slug priority, broken pages (≥400) excluded from the page budget and reported as evidence.
- Motion UI matching encircle-ai.vercel.app: glass pill header, nav text roll, orbit-comet + bubble buttons, hero grid with
  cursor spotlight and beams, halo, orbit rings and floating chips, drifting auras, blur-up reveals, count-ups, animated score
  bars, agent-style progress, Lenis smooth scroll. Hydration-safe client primitives; `prefers-reduced-motion` respected.
- 15 unit tests for the local analyst and the form classifier.
### Fixed
- Form classifier matched substrings ("facebook" → booking, "update" → date, "profile" → file upload). Now whole-word.
- SaaS sites no longer classified as marketplaces; noisy offerings (UI strings, lone words, sector tags) filtered.
- Executive summary no longer repeats the business name or cuts words.

## 0.1.0 - 2026-12-21
### Added
- Next.js 16 app with Encircle brand design system (tokens from encircle-ai.vercel.app, AA-adjusted gold text).
- SSRF-guarded fetch, polite crawler (robots, sitemap, priority frontier), page extraction.
- `detect-rules@2026.12.1`: ~100 technology rules with certainty aggregation, implications, spoofable/external-host limitations.
- Capability detection (forms, search, accounts, checkout, booking, docs, content, catalogue, uploads, structured data).
- Provider-independent LLM layer (Gemini default, Claude adapter), retries, confidential-data block, call log.
- `catalogue@2026.12.1` (14 categories), prompts `business@1.0.0`, `opportunities@1.0.0`, `narrative@1.0.0`, grounding.
- `rubric@1.0.0`: 8 weighted criteria, deterministic adjustments, feasibility rules, ranking.
- Pipeline with idempotent stages, Inngest + inline runners, partial results.
- UI: dashboard, new assessment, live progress, summary, 16-section full report, methodology, access gate, print/PDF.
- Tests: 63 unit tests, detection benchmark, Playwright e2e smoke; `npm run assess` CLI.

### Fixed during first real run
- CMS asset paths on a different host (e.g. a separate headless CMS) were inferring the site's platform → now labelled
  external and capped at "possible".
- Global link colour overrode button text colour (CSS moved into cascade layers).
- Wide tables overflowed on mobile.
