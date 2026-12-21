import type { Feasibility } from "@/lib/db/schema";
import type { OpportunityDraft } from "@/lib/intel/schemas";

/**
 * Transparent prioritisation rubric (docs/ANALYSIS_PIPELINE.md#scoring).
 * The model supplies categorical ratings WITH reasons; this code turns them into points using fixed tables,
 * applies deterministic evidence-based adjustments, and classifies feasibility with explicit rules.
 * Same inputs => same outputs. Change anything here => bump RUBRIC_VERSION.
 */
export const RUBRIC_VERSION = "rubric@1.0.0";

export type Level = "low" | "medium" | "high";

export interface ScoringContext {
  /** A confirmed/inferred platform with a known integration surface (API/app framework). */
  hasKnownIntegrationSurface: boolean;
  /** Evidence suggests content is client-rendered: weaker public evidence. */
  clientRenderedShell: boolean;
  /** Number of valid evidence refs backing the opportunity. */
  validEvidenceCount: number;
  /** Share of the opportunity's claims flagged as weakly grounded. */
  weaklyGrounded: boolean;
  /** Deterministic content-volume signals. */
  contentPages: number;
  hasSupportContent: boolean;
}

export const CRITERIA = [
  { key: "businessValue", label: "Business value", weight: 0.25, direction: "higher_is_better" },
  { key: "technicalFeasibility", label: "Technical feasibility", weight: 0.2, direction: "higher_is_better" },
  { key: "dataReadiness", label: "Data readiness", weight: 0.15, direction: "higher_is_better" },
  { key: "integrationComplexity", label: "Integration complexity", weight: 0.1, direction: "lower_is_better" },
  { key: "implementationEffort", label: "Implementation effort", weight: 0.1, direction: "lower_is_better" },
  { key: "operationalRisk", label: "Operational risk", weight: 0.08, direction: "lower_is_better" },
  { key: "privacySensitivity", label: "Security & privacy exposure", weight: 0.07, direction: "lower_is_better" },
  { key: "runningCost", label: "Expected running cost", weight: 0.05, direction: "lower_is_better" },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];

export interface CriterionScore {
  label: string;
  rating: string;
  points: number; // 0..100, already direction-adjusted (100 = best)
  weight: number;
  source: "model" | "rule" | "model+rule";
  reason: string;
  adjustments: string[];
}

export interface ScoreResult {
  criteria: Record<CriterionKey, CriterionScore>;
  priorityScore: number; // 0..100
  feasibility: Feasibility;
  feasibilityReasons: string[];
  rubricVersion: string;
}

const UP: Record<Level, number> = { low: 20, medium: 60, high: 100 };
const DOWN: Record<Level, number> = { low: 100, medium: 60, high: 20 };
const EFFORT: Record<"small" | "medium" | "large", number> = { small: 100, medium: 60, large: 20 };
const lower = (l: Level): Level => (l === "high" ? "medium" : "low");

export function scoreOpportunity(op: OpportunityDraft, ctx: ScoringContext): ScoreResult {
  const a = op.assessment;
  const adj = (list: string[], cond: boolean, note: string) => cond && list.push(note);

  // Data readiness: cap when nothing in the evidence shows the data exists.
  let data = a.dataReadiness.rating as Level;
  const dataAdj: string[] = [];
  if (data === "high" && ctx.contentPages < 5 && !ctx.hasSupportContent) {
    data = "medium";
    dataAdj.push("Capped at medium: fewer than 5 content pages and no support/FAQ content observed.");
  }

  // Integration complexity: known platform API lowers it one step; client-rendered/unknown stack raises uncertainty.
  let integ = a.integrationComplexity.rating as Level;
  const integAdj: string[] = [];
  if (ctx.hasKnownIntegrationSurface && integ === "high") {
    integ = "medium";
    integAdj.push("Lowered to medium: a detected platform exposes a documented integration surface.");
  }
  if (!ctx.hasKnownIntegrationSurface && integ === "low") {
    integ = "medium";
    integAdj.push("Raised to medium: no platform with a known integration surface was confirmed.");
  }

  // Technical feasibility is rule-derived (not a model rating).
  const feasAdj: string[] = [];
  let feasPoints = DOWN[integ];
  adj(feasAdj, true, `Base from integration complexity (${integ}).`);
  if (ctx.hasKnownIntegrationSurface) {
    feasPoints = Math.min(100, feasPoints + 15);
    feasAdj.push("+15: documented platform integration surface detected.");
  }
  if (ctx.clientRenderedShell) {
    feasPoints = Math.max(0, feasPoints - 10);
    feasAdj.push("-10: site is largely client-rendered; less is verifiable from public evidence.");
  }

  // Business value: weak evidence lowers it one step.
  let value = a.businessValue.rating as Level;
  const valueAdj: string[] = [];
  if (ctx.validEvidenceCount < 2 && value !== "low") {
    value = lower(value);
    valueAdj.push("Lowered one step: fewer than 2 valid evidence references.");
  }
  if (ctx.weaklyGrounded && value !== "low") {
    value = lower(value);
    valueAdj.push("Lowered one step: supporting claims are weakly grounded in the cited evidence.");
  }

  const criteria: Record<CriterionKey, CriterionScore> = {
    businessValue: mk("Business value", value, UP[value], 0.25, valueAdj.length ? "model+rule" : "model", a.businessValue.reason, valueAdj),
    technicalFeasibility: mk("Technical feasibility", levelFromPoints(feasPoints), feasPoints, 0.2, "rule", "Derived from integration complexity and detected integration surfaces.", feasAdj),
    dataReadiness: mk("Data readiness", data, UP[data], 0.15, dataAdj.length ? "model+rule" : "model", a.dataReadiness.reason, dataAdj),
    integrationComplexity: mk("Integration complexity", integ, DOWN[integ], 0.1, integAdj.length ? "model+rule" : "model", a.integrationComplexity.reason, integAdj),
    implementationEffort: mk("Implementation effort", a.implementationEffort.rating, EFFORT[a.implementationEffort.rating], 0.1, "model", a.implementationEffort.reason, []),
    operationalRisk: mk("Operational risk", a.operationalRisk.rating, DOWN[a.operationalRisk.rating], 0.08, "model", a.operationalRisk.reason, []),
    privacySensitivity: mk("Security & privacy exposure", a.privacySensitivity.rating, DOWN[a.privacySensitivity.rating], 0.07, "model", a.privacySensitivity.reason, []),
    runningCost: mk("Expected running cost", a.runningCost.rating, DOWN[a.runningCost.rating], 0.05, "model", a.runningCost.reason, []),
  };

  const priorityScore = Math.round(Object.values(criteria).reduce((s, c) => s + c.points * c.weight, 0));
  const { feasibility, reasons } = classify(op, criteria, ctx);
  return { criteria, priorityScore, feasibility, feasibilityReasons: reasons, rubricVersion: RUBRIC_VERSION };
}

function mk(label: string, rating: string, points: number, weight: number, source: CriterionScore["source"], reason: string, adjustments: string[]): CriterionScore {
  return { label, rating, points, weight, source, reason, adjustments };
}

function levelFromPoints(p: number): Level {
  return p >= 80 ? "high" : p >= 50 ? "medium" : "low";
}

/** Feasibility classes — explicit, ordered rules. A high priority score is NOT readiness. */
function classify(op: OpportunityDraft, c: Record<CriterionKey, CriterionScore>, ctx: ScoringContext): { feasibility: Feasibility; reasons: string[] } {
  const r: string[] = [];
  const value = c.businessValue.rating;
  const risk = op.assessment.operationalRisk.rating;
  const effort = op.assessment.implementationEffort.rating;
  const privacy = op.assessment.privacySensitivity.rating;
  const data = c.dataReadiness.rating;

  if (value === "low" && (risk === "high" || effort === "large")) {
    r.push("Low business value relative to high risk or large effort.");
    return { feasibility: "not_recommended", reasons: r };
  }
  if (privacy === "high" && data === "low") {
    r.push("High privacy exposure while the required data is not yet confirmed.");
    return { feasibility: "not_recommended", reasons: r };
  }

  const discovery: string[] = [];
  if (data === "low") discovery.push("Required data has not been confirmed.");
  if (ctx.validEvidenceCount < 2) discovery.push("Fewer than two pieces of supporting evidence.");
  if (ctx.weaklyGrounded) discovery.push("Supporting statements are only weakly matched to the cited evidence.");
  if (!ctx.hasKnownIntegrationSurface && c.integrationComplexity.rating !== "low") discovery.push("Integration point depends on systems not visible publicly.");
  if (op.openQuestions.length >= 3) discovery.push(`${op.openQuestions.length} open questions must be answered first.`);
  if (discovery.length >= 2 || data === "low") return { feasibility: "needs_discovery", reasons: discovery };

  const ready =
    c.technicalFeasibility.points >= 80 && (data === "high" || data === "medium") && risk !== "high" && effort !== "large" && ctx.hasKnownIntegrationSurface;
  if (ready) {
    r.push("Integration surface confirmed, data appears available, effort and risk are manageable.");
    return { feasibility: "ready", reasons: r };
  }

  if (c.technicalFeasibility.points < 80) r.push("Technical feasibility below the 'ready' threshold (80).");
  if (effort === "large") r.push("Large implementation effort.");
  if (risk === "high") r.push("High operational risk needs safeguards (human review, fallbacks).");
  if (!ctx.hasKnownIntegrationSurface) r.push("Integration surface must be confirmed.");
  r.push(...discovery);
  return { feasibility: "with_prerequisites", reasons: r.length ? r : ["Prerequisites listed in dependencies must be in place first."] };
}

/** Deterministic ranking: feasibility class first (ready > prerequisites > discovery > not recommended), then score. */
const CLASS_ORDER: Record<Feasibility, number> = { ready: 0, with_prerequisites: 1, needs_discovery: 2, not_recommended: 3 };
export function rankOpportunities<T extends { feasibility: Feasibility; priorityScore: number; title: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => CLASS_ORDER[a.feasibility] - CLASS_ORDER[b.feasibility] || b.priorityScore - a.priorityScore || a.title.localeCompare(b.title));
}
