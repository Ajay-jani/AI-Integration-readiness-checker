# Design reference analysis

Reference: https://encircle-ai.vercel.app/index.html (Encircle's own site). Used for **visual identity only** — colours,
type, radii, tone — not layouts. The checker is a data-dense work tool; the reference is a marketing site.

## Extracted from the reference CSS
| Aspect | Reference | Adopted as |
|---|---|---|
| Brand accent | gold `#EDA800`, hover `#D49600` | `--brand-gold`, `--brand-gold-hover` |
| Ink / headings | `#0F0F10`, `#141414` | `--brand-ink`, `--text-heading` |
| Body / muted | `#4B5058`-range greys | `--text-secondary`, `--text-muted` |
| Lines | `#D9DBE0` | `--line` |
| Warm neutrals | `#FFFAF0`, `#EBE6DA`, `#ECE4D2` | `--bg`, `--surface-warm`, `--surface-sunken` |
| Type | Inter 400–800, headings 800 with −0.04em tracking; JetBrains Mono labels; Figtree nav | same |
| Shape | radii 8/10/12/18 px, pill buttons | `--radius-*`, `rounded-full` buttons |
| Mood | confident, black hero blocks with gold eyebrow | summary "Recommendation" panel |

## Deliberate departures
- **Gold text for small type is darkened to `#8D6500`** (`--brand-gold-text`): `#EDA800` on white fails WCAG AA for text.
  Bright gold is kept for fills, bars and decorative accents only.
- Semantic colours (success/warning/error/info) added — the reference has none; tuned warm to sit with the palette.
  No blue as a brand colour (the reference has none); info uses a muted teal-slate.
- Denser spacing and 13–15 px body text in tables: reports need scanning, not scrolling.
- Logo: official `logo-dark.svg` from the reference, stored at `public/brand/encircle-logo.svg` (verified paths only).
