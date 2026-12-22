import Link from "next/link";
import type { ReactNode } from "react";
import { Reveal } from "./motion";
import { OrbitRing } from "./orbit-ring";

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

/** Top of a team page: a title, one line of help, and what you can do here. */
export function ToolHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="break-words text-section font-extrabold leading-tight tracking-[-0.025em] text-heading">{title}</h1>
        {description && <p className="mt-1 max-w-[80ch] text-body text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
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
    <span title={title} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-micro font-semibold", TONES[tone])}>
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

export const FEASIBILITY_META: Record<string, { label: string; tone: Tone }> = {
  ready: { label: "Ready to build", tone: "success" },
  with_prerequisites: { label: "Prepare first", tone: "gold" },
  needs_discovery: { label: "Ask first", tone: "info" },
  not_recommended: { label: "Leave for now", tone: "neutral" },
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

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="t-card px-6 py-12 text-center">
      <h2 className="text-sub font-bold text-heading">{title}</h2>
      {children && <p className="mx-auto mt-1.5 max-w-xl text-body text-secondary">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Callout({ tone = "info", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div role="note" className={cx("rounded-[var(--radius-md)] px-4 py-3 text-small", TONES[tone])}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}

export function formatDate(d: Date | string | null) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
}
