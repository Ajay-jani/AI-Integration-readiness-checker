import { scoreColor } from "@/lib/report/plain";
import type { Tone } from "@/lib/report/brief";
import { FEASIBILITY_META } from "../ui";

/** Small pieces shared by the scan workspace and the scan list. */

const DOT: Record<string, string> = { ready: "bg-success-fill", with_prerequisites: "bg-gold", needs_discovery: "bg-info-fill", not_recommended: "bg-line-strong" };

export function StatusDot({ feasibility }: { feasibility: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-caption font-medium text-secondary">
      <span aria-hidden className={`h-2 w-2 rounded-full ${DOT[feasibility ?? ""] ?? "bg-line-strong"}`} />
      {FEASIBILITY_META[feasibility ?? ""]?.label ?? "Not scored"}
    </span>
  );
}

/** A score as one number in the score colours. */
export function ScoreChip({ score, large }: { score: number | null; large?: boolean }) {
  if (score == null) return <span className="text-caption text-muted">No score</span>;
  const c = scoreColor(score);
  return (
    <span className={`relative inline-grid shrink-0 place-items-center rounded-full border-2 font-bold tabular-nums ${large ? "h-12 w-12 text-sub" : "h-9 w-9 text-caption"}`} style={{ borderColor: c.stroke, color: c.text }}>
      <span className="sr-only">Score </span>
      {score}
    </span>
  );
}

const TONE: Record<Tone, string> = { good: "bg-success-fill", mid: "bg-gold", bad: "bg-error-fill", none: "bg-line-strong" };
export function Rating({ word, tone }: { word: string; tone: Tone }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${TONE[tone]}`} />
      {word}
    </span>
  );
}
