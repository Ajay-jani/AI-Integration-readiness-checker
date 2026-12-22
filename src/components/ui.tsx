import Link from "next/link";
import type React from "react";
import type { ReactNode } from "react";
import { BarFill, CountUp, Reveal } from "./motion";
import { OrbitRing } from "./orbit-ring";
import { scoreColor } from "@/lib/report/plain";

/** Shared UI primitives. One version of each component, token-based styling only. */

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className, as: Tag = "section", lift, reveal, ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article"; id?: string; "aria-labelledby"?: string; lift?: boolean; reveal?: number }) {
  return (
    <Reveal as={Tag} r={reveal} className={cx("min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface shadow-card", lift && "card-lift", className)} {...rest}>
      {children}
    </Reveal>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && (
          <Reveal as="p" dir="left" className="eyebrow-pill mb-4">
            {eyebrow}
          </Reveal>
        )}
        <Reveal as="h1" r={1} className="h-display break-words text-[34px] md:text-[48px]">
          {title}
        </Reveal>
        {description && (
          <Reveal as="div" r={2} className="mt-4 text-[16px] leading-relaxed text-secondary">
            {description}
          </Reveal>
        )}
      </div>
      {actions && (
        <Reveal r={3} className="flex shrink-0 flex-wrap gap-3">
          {actions}
        </Reveal>
      )}
    </header>
  );
}

type ButtonVariant = "primary" | "gold" | "secondary" | "ghost";

/** Reference-style pill button: bubble fill from the pointer + comet orbiting the outline. */
export function ButtonLink({ href, children, variant = "primary", size, className }: { href: string; children: ReactNode; variant?: ButtonVariant; size?: "sm"; className?: string }) {
  return (
    <Link href={href} className={cx(buttonClass(variant, size), className)}>
      {children}
      {variant !== "ghost" && <OrbitRing />}
    </Link>
  );
}

/**
 * Same pill button as ButtonLink, as a plain <a> (file downloads and in-page anchors, which must not go through
 * the client router). Keeps the orbit outline, so it has the same border as every other button.
 */
export function ButtonAnchor({ href, children, variant = "secondary", icon, download, className }: { href: string; children: ReactNode; variant?: ButtonVariant; icon?: ReactNode; download?: boolean; className?: string }) {
  return (
    <a href={href} download={download || undefined} className={cx(buttonClass(variant), "gap-2", className)}>
      {icon}
      {children}
      {variant !== "ghost" && <OrbitRing />}
    </a>
  );
}

export function buttonClass(variant: ButtonVariant = "primary", size?: "sm") {
  const v = variant === "primary" ? "btn--ink" : variant === "gold" ? "btn--gold" : variant === "secondary" ? "btn--outline" : "btn--ghost";
  return cx("btn", v, size === "sm" && "btn--sm");
}

type Tone = "success" | "warning" | "error" | "info" | "gold" | "neutral";
const TONES: Record<Tone, string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  error: "bg-error-soft text-error",
  info: "bg-info-soft text-info",
  gold: "bg-gold-wash text-gold-text",
  neutral: "bg-surface-sunken text-secondary",
};

export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold", TONES[tone])}>
      {children}
    </span>
  );
}

export const CERTAINTY_META: Record<string, { label: string; tone: Tone; help: string }> = {
  confirmed: { label: "Confirmed", tone: "success", help: "Directly observed with decisive or multiple independent signals." },
  inferred: { label: "Likely", tone: "info", help: "One strong signal, or implied by a confirmed finding." },
  possible: { label: "Possible", tone: "warning", help: "Only weak signals — treat as a lead to verify." },
  unknown: { label: "Unknown", tone: "neutral", help: "Not determinable from available evidence." },
  needs_confirmation: { label: "Needs confirmation", tone: "warning", help: "Requires confirmation from the business." },
};

export function CertaintyBadge({ certainty }: { certainty: string }) {
  const m = CERTAINTY_META[certainty] ?? CERTAINTY_META.unknown;
  return (
    <Badge tone={m.tone} title={m.help}>
      {m.label}
    </Badge>
  );
}

export const FEASIBILITY_META: Record<string, { label: string; tone: Tone; short: string }> = {
  ready: { label: "Ready now", tone: "success", short: "Ready now" },
  with_prerequisites: { label: "Needs groundwork first", tone: "gold", short: "Groundwork first" },
  needs_discovery: { label: "Needs a closer look", tone: "info", short: "Closer look" },
  not_recommended: { label: "Not recommended yet", tone: "neutral", short: "Not yet" },
};

export function FeasibilityBadge({ feasibility }: { feasibility: string | null }) {
  const m = feasibility ? FEASIBILITY_META[feasibility] : null;
  return <Badge tone={m?.tone ?? "neutral"}>{m?.label ?? "Not scored"}</Badge>;
}

export const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Queued", tone: "neutral" },
  running: { label: "Analysing", tone: "gold" },
  completed: { label: "Completed", tone: "success" },
  partial: { label: "Partial", tone: "warning" },
  failed: { label: "Failed", tone: "error" },
};

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.queued;
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

/** Score bar: always shows the number; the bar is decorative (aria-hidden). */
export function ScoreBar({ value, label }: { value: number | null; label?: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
        <BarFill value={v} className="h-full rounded-full" color={scoreColor(v).stroke} />
      </div>
      <span className="text-[13px] font-semibold tabular-nums text-ink">
        {value == null ? "—" : v}
        <span className="text-muted">/100</span>
        {label && <span className="sr-only"> {label}</span>}
      </span>
    </div>
  );
}

/** Link to an evidence item in the report appendix. */
export function EvidenceRef({ refId, base = "" }: { refId: string; base?: string }) {
  return (
    <a
      href={`${base}#${refId}`}
      className="inline-flex items-center rounded-md border border-line bg-surface-warm px-1.5 py-px font-mono text-[11.5px] font-medium text-gold-text no-underline hover:border-gold"
      aria-label={`Evidence ${refId}`}
    >
      {refId}
    </a>
  );
}

/**
 * Evidence links. Default: one readable "N sources" link to the first item (the codes are listed on hover), because a
 * row of E12/E14 codes means nothing to a reader. variant="list" shows every code (full report, for checking).
 */
export function EvidenceRefs({ refs, base = "", max = 6, variant = "count" }: { refs: string[]; base?: string; max?: number; variant?: "count" | "list" }) {
  if (!refs?.length) return <span className="text-[12.5px] text-muted">No direct evidence</span>;
  if (variant === "count") {
    return (
      <a
        href={`${base}#${refs[0]}`}
        title={`Evidence: ${refs.join(", ")}`}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-surface-warm px-2.5 py-0.5 text-[12px] font-semibold text-heading no-underline transition-colors hover:border-gold hover:bg-gold-wash"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 text-gold-hover" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 014 4l-1 1M9 11.5l-1 1a2.8 2.8 0 01-4-4l1-1" strokeLinecap="round" /></svg>
        {refs.length} source{refs.length === 1 ? "" : "s"}
      </a>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {refs.slice(0, max).map((r) => (
        <EvidenceRef key={r} refId={r} base={base} />
      ))}
      {refs.length > max && <span className="whitespace-nowrap text-[12px] text-muted">+{refs.length - max} more</span>}
    </span>
  );
}

export function Stat({ label, value, hint, reveal, icon }: { label: string; value: ReactNode; hint?: string; reveal?: number; icon?: ReactNode }) {
  return (
    <Reveal r={reveal} className="card-lift rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3.5">
      <dt className={cx("font-medium text-secondary", icon ? "flex items-center gap-2.5 text-[14px] leading-tight" : "text-[12.5px]")}>
        {icon && (
          <span aria-hidden className="ec-tile ec-icon shrink-0">
            {icon}
          </span>
        )}
        {label}
      </dt>
      {/* Numbers count up when scrolled into view; the real value is rendered first. */}
      <dd className="mt-1 font-display text-[28px] font-extrabold tracking-[-0.03em] text-heading tabular-nums">{typeof value === "number" ? <CountUp value={value} /> : value}</dd>
      {hint && <p className="mt-0.5 text-[12px] text-muted">{hint}</p>}
    </Reveal>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Reveal className="panel-warm px-6 py-12 text-center">
      <h2 className="h-section text-[19px]">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-xl text-secondary">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </Reveal>
  );
}

export function Callout({ tone = "info", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div role="note" className={cx("rounded-[var(--radius-md)] px-4 py-3 text-[14px]", TONES[tone])}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}

export function SectionTitle({ id, eyebrow, children, description }: { id?: string; eyebrow?: string; children: ReactNode; description?: ReactNode }) {
  return (
    <Reveal className="mb-5">
      {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
      <h2 id={id} className="h-section scroll-mt-32 text-[24px] md:text-[26px]">
        {children}
      </h2>
      {description && <p className="mt-1 text-[14px] text-secondary">{description}</p>}
    </Reveal>
  );
}

export function formatDate(d: Date | string | null) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
}
