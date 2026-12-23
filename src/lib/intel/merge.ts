import type { OpportunitiesOutput, OpportunityDraft } from "./schemas";

/** One model's answer with its ideas already checked: only ideas that cite real evidence, plus how well they match it. */
export interface CheckedIdeas {
  by: string; // e.g. "groq:openai/gpt-oss-120b"
  ideas: { op: OpportunityDraft; validRefs: string[]; support: number; weak: boolean }[];
  output: OpportunitiesOutput;
}

/**
 * Combines the answers of lighter models when no strong model was free. Code decides, not a model:
 * an idea type suggested by both comes first, then the better supported one; one idea per category, `max` in total.
 */
export function mergeIdeas(answers: CheckedIdeas[], max = 4) {
  const votes = new Map<string, number>();
  for (const a of answers) for (const c of new Set(a.ideas.map((i) => i.op.categoryId))) votes.set(c, (votes.get(c) ?? 0) + 1);
  const quality = (i: CheckedIdeas["ideas"][number]) => (i.weak ? 0 : 1) + i.support + Math.min(i.validRefs.length, 6) / 6;
  const all = answers.flatMap((a) => a.ideas.map((i) => ({ ...i, by: a.by, votes: votes.get(i.op.categoryId)! })));
  all.sort((x, y) => y.votes - x.votes || quality(y) - quality(x));
  const picked: typeof all = [];
  for (const i of all) if (picked.length < max && !picked.some((p) => p.op.categoryId === i.op.categoryId)) picked.push(i);
  const used = new Set(picked.map((p) => p.op.categoryId));
  const notRecommended = new Map(answers.flatMap((a) => a.output.notRecommended).filter((n) => !used.has(n.categoryId)).map((n) => [n.categoryId, n]));
  return { picked, notRecommended: [...notRecommended.values()] };
}
