# UX & information architecture

Two clearly separated areas, so a first-time visitor only ever sees one next step.

```
PUBLIC (website visitors)
/                          Landing: hero with the scan form (URL; business type + objective optional),
                           How it works (3 steps), What you get (+ labelled example result), Safe by design, final CTA
/scan/[id]                 Stepper  1 Scan → 2 Your details → 3 Your report
                             1 running   → plain-language live progress (polls)
                             2 finished  → score ring + band + platform, locked card preview, lead form with consent
                             3 unlocked  → score + 5-part breakdown ("Automated check · fixed rules")
                                           → detected signals in 4 groups ("Automated check")
                                           → 3–4 feature cards ("AI suggestion" / "Rule-based suggestion")
                                           → Request a Live Prototype / Integration Walkthrough → disclaimer
                             failed      → friendly reason + "Try another address"
/scan/[id]/pdf             audit PDF (after step 2) · falls back to /scan/[id]/audit (printable) without Chromium
/privacy                   privacy notice

TEAM (/admin, sign-in required)
/admin/login               email + password
/admin                     Leads & scans: site, score, status, lead, email status, walkthrough, date
/admin/scans/[id]          technical summary · /report → full 16-section evidence report
/admin/new                 internal scan (depth, confidential documents)
/admin/methodology         certainty, scoring, versions
```

## Principles
- One primary action per screen (gold button); everything else is secondary.
- Plain language for visitors: no stage names, version strings or evidence IDs on public pages.
- Every finding says where it came from: automated check or AI / rule-based suggestion.
- Unconfirmed facts say so ("possibly WordPress"); nothing is shown as more certain than the evidence.
