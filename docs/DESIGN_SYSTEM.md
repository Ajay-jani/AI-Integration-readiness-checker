# Design system

**Single source of truth: `src/app/globals.css`** (CSS custom properties → Tailwind v4 `@theme inline`). Components never
hard-code colours; use the token utilities (`bg-surface`, `text-heading`, `text-gold-text`, `border-line`…).

## Tokens
- **Colour:** brand (gold, gold-hover, gold-text, gold-wash, ink) · text (heading, ink, secondary, muted, inverse) ·
  surface (bg, surface, surface-warm, surface-sunken, surface-inverse) · line (line, line-strong, divider) ·
  semantic (success, warning, error, info — each with text + fill + wash).
- **Type:** Inter (`font-sans`, `font-display`), Figtree (`font-nav`), JetBrains Mono (`font-mono`). Classes `.h-display`,
  `.h-section`, `.eyebrow` live in `@layer components`; element defaults in `@layer base`, so utilities always win.
- **Type scale (the only sizes allowed):** `text-title` 32–42 · `text-section` 24–30 · `text-card` 21 · `text-sub` 18 ·
  `text-lead` 16.5 (also form fields: under 16 px iPhones zoom in) · `text-body` 15 · `text-small` 14 · `text-caption` 13 ·
  `text-micro` 12. `tests/brand-style.test.ts` fails on one-off sizes, raw hex colours or low contrast.
- **Radius:** `--radius-sm` 10 · `--radius-md` 14 · `--radius-card` 18 · `--radius-lg` 22 · `--radius-panel` 24–36 · pills `rounded-full`.
- **Spacing:** `--section-gap` 48–80 between public sections; admin stays denser.
- **Elevation:** `shadow-card` only. Flat elsewhere.

## Components (`src/components/ui.tsx`, `report-blocks.tsx`)
Card · PageHeader · ButtonLink / buttonClass (primary ink, secondary outline, ghost) · Badge (tones) · CertaintyBadge ·
FeasibilityBadge · StatusBadge · ScoreBar · EvidenceRef(s) (`E12` chips linking to the appendix) · Stat · Callout ·
EmptyState · SectionTitle · OpportunityCard · OpportunityDetail · TechnologyTable · BusinessOverview ·
FeasibilityDistribution · CriteriaTable · EvidenceAppendix · StageNotices.

## Meaning is never colour-only
Certainty and feasibility badges always carry a text label; distribution bars have an `aria-label` and a legend with counts.

## Accessibility checklist
AA contrast for all text tokens · visible `:focus-visible` ring · semantic tables with `scope` and captions · skip-free
simple layout · `prefers-reduced-motion` respected · form errors linked via `aria-describedby` and `role="alert"`.

## Print
`.no-print`, `.print-break`, `.avoid-break`; A4 margins; shadows removed. "Save as PDF" uses the browser print dialog.
