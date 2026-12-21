/**
 * Deterministic citation verification — the main anti-hallucination control.
 *  1. Every cited ref must exist in the evidence pack the model was given (else: invalid ref, removed).
 *  2. A claim left with no valid refs is dropped (uncited claims never reach the report).
 *  3. Lexical support: the claim should share meaningful words with its cited excerpts. Low overlap is
 *     flagged "weak" (kept, shown with a warning) — a cheap check, not proof of correctness.
 */

const STOP = new Set(
  "a an and are as at be by for from has have in into is it its of on or our that the their this to was we with you your they them can will may also more most all any about how what which who".split(" "),
);

export function contentWords(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .map((w) => w.replace(/^-+|-+$/g, ""))
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem),
  );
}

function stem(w: string): string {
  return w.replace(/(ings|ing|ies|es|s|ed|ly)$/, "") || w;
}

export function lexicalSupport(claim: string, excerpts: string[]): number {
  const c = contentWords(claim);
  if (c.size === 0) return 1;
  const e = contentWords(excerpts.join(" "));
  let hit = 0;
  for (const w of c) if (e.has(w)) hit++;
  return hit / c.size;
}

export const WEAK_SUPPORT_THRESHOLD = 0.2;

export interface GroundingStats {
  claims: number;
  kept: number;
  droppedUncited: number;
  invalidRefs: number;
  weak: number;
}

export interface Grounded<T> {
  value: T;
  validRefs: string[];
  support: number;
  weak: boolean;
}

/** Verifies one claim. Returns null when it must be dropped. */
export function groundClaim<T>(
  value: T,
  text: string,
  refs: string[],
  evidenceText: Map<string, string>,
  stats: GroundingStats,
): Grounded<T> | null {
  stats.claims++;
  const validRefs = [...new Set(refs)].filter((r) => evidenceText.has(r));
  stats.invalidRefs += new Set(refs).size - validRefs.length;
  if (validRefs.length === 0) {
    stats.droppedUncited++;
    return null;
  }
  const support = lexicalSupport(text, validRefs.map((r) => evidenceText.get(r)!));
  const weak = support < WEAK_SUPPORT_THRESHOLD;
  if (weak) stats.weak++;
  stats.kept++;
  return { value, validRefs, support: Math.round(support * 100) / 100, weak };
}

export const emptyStats = (): GroundingStats => ({ claims: 0, kept: 0, droppedUncited: 0, invalidRefs: 0, weak: 0 });

/** Hallucination-rate proxy recorded per assessment: share of claims that cited nothing real. */
export function unsupportedRate(s: GroundingStats): number {
  return s.claims === 0 ? 0 : Math.round(((s.droppedUncited + s.weak) / s.claims) * 1000) / 1000;
}
