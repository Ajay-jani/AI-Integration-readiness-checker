# Design reference analysis

Reference: https://encircle-ai.vercel.app/index.html (Encircle's own site). Used for **visual identity only** - colours,
type, radii, tone - not layouts. The checker is a data-dense work tool; the reference is a marketing site.

## Extracted from the reference CSS
| Aspect | Reference | Adopted as |
|---|---|---|
| Brand accent | gold `#EDA800`, hover `#D49600` | `--brand-gold`, `--brand-gold-hover` |
| Ink / headings | `#1F1D26` (measured on the rendered page, 2026-12-22) | `--brand-ink`, `--text-heading` |
| Body / muted | `#5D5A6B`, `#6B6778`, `#2B2935` | `--text-secondary`, `--text-muted`, `--text` |
| Lines | `#E7E3DA`, stronger `#D9D4C8`, gold `#F1E2B8` | `--border`, `--border-strong`, `--border-gold` |
| Warm neutrals | `#FFFAF0`, `#EBE6DA`, `#ECE4D2` | `--bg`, `--surface-warm`, `--surface-sunken` |
| Type | Inter 400–800, headings 800 with −0.04em tracking; JetBrains Mono labels; Figtree nav | same |
| Shape | radii 10/14/18/22 px, big panels 24–36 px, pill buttons | `--radius-sm/md/card/lg/panel` |
| Section titles | 42 px desktop, 32 px phone; smaller titles 30 / 24 px | `text-title`, `text-section` |
| Section spacing | 80 px | `--section-gap` (48–80 px) |
| Mood | confident, black hero blocks with gold eyebrow | summary "Recommendation" panel |

## Deliberate departures
- **Gold text on light backgrounds is `#B87E00`** (`--brand-gold-text`, user decision 2026-12-23): 3.5:1 on white, WCAG AA for
  large text, not for small text (4.5:1). Bright `#EDA800` is for fills, lines, dark panels and the logo.
- Semantic colours (success/warning/error/info) added - the reference has none; tuned warm to sit with the palette.
  No blue as a brand colour (the reference has none); info uses a muted teal-slate.
- Denser spacing and 13–15 px body text in tables: reports need scanning, not scrolling.
- Logo: official `logo-dark.svg` from the reference, stored at `public/brand/encircle-logo.svg` (verified paths only).
