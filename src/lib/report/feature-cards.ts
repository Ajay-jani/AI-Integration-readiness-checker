import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import { objectiveMatches } from "@/lib/intel/objectives";
import type { OpportunityDraft } from "@/lib/intel/schemas";

/**
 * Plan §2: show 3 to 4 feature cards, quick low-friction plug-ins first. Each card says what the feature does,
 * how it plugs in without a rebuild (API, webhook or embeddable component) and the expected business value,
 * and points to the evidence it is based on. Cards without a connection method or evidence are dropped (§5).
 */
export interface OpportunityRow {
  id: string;
  categoryId: string;
  title: string;
  data: Record<string, unknown>;
  feasibility: string | null;
  priorityScore: number | null;
  evidenceRefs: string[];
  grounding: Record<string, unknown>;
}

export interface FeatureCard {
  id: string;
  title: string;
  category: string;
  whatItDoes: string;
  howItPlugsIn: string;
  connection: "api" | "webhook" | "embed";
  connectionLabel: string;
  businessValue: string;
  effort: "small" | "medium" | "large";
  effortLabel: string;
  feasibility: string;
  matchesObjective: boolean;
  basedOn: { ref: string; text: string }[];
  /** Plan §5 "clear labels": whether the idea came from an AI model or from Encircle's rule-based analyst. */
  source: "ai" | "rules";
}

export const CONNECTION_LABEL = { api: "Connects through an API", webhook: "Connects through a webhook", embed: "Embeddable component" } as const;
export const EFFORT_LABEL = { small: "Quick plug-in", medium: "Moderate integration", large: "Larger project" } as const;
const EFFORT_RANK = { small: 0, medium: 1, large: 2 } as const;
const FEAS_RANK: Record<string, number> = { ready: 0, with_prerequisites: 1, needs_discovery: 2 };
const MAX_CARDS = 4;

export function selectFeatureCards(rows: OpportunityRow[], evidenceText: Map<string, string>, objective?: string | null): FeatureCard[] {
  const cards: FeatureCard[] = [];
  for (const o of rows) {
    if (!o.feasibility || o.feasibility === "not_recommended") continue;
    const d = o.data as unknown as OpportunityDraft;
    if (!d.connection || !o.evidenceRefs.length) continue; // plan §5: must say how it connects and cite evidence
    const effort = (d.assessment?.implementationEffort?.rating ?? "medium") as FeatureCard["effort"];
    cards.push({
      id: o.id,
      title: o.title,
      category: CATEGORY_BY_ID.get(o.categoryId)?.name ?? o.categoryId,
      whatItDoes: d.proposedCapability,
      howItPlugsIn: d.integrationPoint,
      connection: d.connection,
      connectionLabel: CONNECTION_LABEL[d.connection],
      businessValue: d.expectedBenefit,
      effort,
      effortLabel: EFFORT_LABEL[effort],
      feasibility: o.feasibility,
      matchesObjective: objectiveMatches(objective, o.categoryId),
      basedOn: distinctEvidence(o.evidenceRefs, evidenceText),
      source: typeof o.grounding?.method === "string" && o.grounding.method.startsWith("local-analyst") ? "rules" : "ai",
    });
  }
  const priority = new Map(rows.map((r) => [r.id, r.priorityScore ?? 0]));
  cards.sort(
    (a, b) =>
      EFFORT_RANK[a.effort] - EFFORT_RANK[b.effort] || // quick, low-friction plug-ins first
      Number(b.matchesObjective) - Number(a.matchesObjective) ||
      (FEAS_RANK[a.feasibility] ?? 3) - (FEAS_RANK[b.feasibility] ?? 3) ||
      (priority.get(b.id) ?? 0) - (priority.get(a.id) ?? 0),
  );
  return cards.slice(0, MAX_CARDS);
}

/** Up to 3 evidence quotes, skipping repeats (the same form or footer often appears on many pages). */
function distinctEvidence(refs: string[], evidenceText: Map<string, string>) {
  const seen = new Set<string>();
  const out: { ref: string; text: string }[] = [];
  for (const ref of refs) {
    const text = shorten(evidenceText.get(ref) ?? "", 110);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push({ ref, text });
    if (out.length === 3) break;
  }
  return out;
}

function shorten(s: string, n: number) {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, "")}…` : t;
}
