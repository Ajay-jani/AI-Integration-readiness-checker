import { createHash } from "node:crypto";
import { countTerm, norm, passageAround } from "./text";

/** Inputs to the local analyst - plain data so it is unit-testable without a database. */
export interface LocalPage {
  id: string;
  url: string;
  pageType: string;
  title: string | null;
  text: string;
  headings: string[];
  navLabels: string[];
  jsonLd: { types: string[]; summary: string }[];
  forms: { purpose: string[]; fields: { type: string; name: string; label: string | null }[] }[];
}
export interface LocalEvidence {
  ref: string;
  kind: string;
  location: string;
  excerpt: string;
  pageId: string | null;
  confidential: boolean;
}
export interface LocalFinding {
  key: string;
  label: string;
  category: string;
  certainty: string;
  refs: string[];
  integration?: string | null;
  detail?: Record<string, unknown>;
}
export interface LocalInput {
  host: string;
  pages: LocalPage[];
  evidence: LocalEvidence[];
  technologies: LocalFinding[];
  capabilities: LocalFinding[];
  /** Visitor's main objective (public form) - matching categories get a small fit boost. */
  objective?: string | null;
}

export interface NewPassage {
  ref: string;
  pageId: string;
  location: string;
  excerpt: string;
  hash: string;
}

/**
 * Finds evidence for a statement. Prefers existing evidence rows; if a cue only occurs in page text that was not
 * stored as evidence, it creates a new passage (exact text from the page) so every statement stays traceable.
 */
export class Citer {
  private nextRef: number;
  readonly added: NewPassage[] = [];
  private readonly evNorm: { e: LocalEvidence; n: string }[];

  constructor(private readonly input: LocalInput) {
    this.nextRef = input.evidence.reduce((m, e) => Math.max(m, Number(e.ref.slice(1)) || 0), 0) + 1;
    // Analyst statements only rest on public website evidence (never confidential documents shown in reports).
    this.evNorm = input.evidence.filter((e) => !e.confidential).map((e) => ({ e, n: norm(e.excerpt) }));
  }

  /** Existing evidence ranked by how many of the cues it contains. */
  find(cues: string[], opts: { kinds?: string[]; pageTypes?: string[]; max?: number } = {}): string[] {
    const pagesOk = opts.pageTypes ? new Set(this.input.pages.filter((p) => opts.pageTypes!.includes(p.pageType)).map((p) => p.id)) : null;
    const scored = this.evNorm
      .filter(({ e }) => (!opts.kinds || opts.kinds.includes(e.kind)) && (!pagesOk || (e.pageId && pagesOk.has(e.pageId))))
      .map(({ e, n }) => ({ ref: e.ref, s: cues.reduce((acc, c) => acc + Math.min(countTerm(n, c), 3), 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    return scored.slice(0, opts.max ?? 3).map((x) => x.ref);
  }

  /** Like find(), but falls back to extracting a passage from page text (stored later as new evidence). */
  cite(cues: string[], opts: { pageTypes?: string[]; max?: number } = {}): string[] {
    const found = this.find(cues, { pageTypes: opts.pageTypes, max: opts.max });
    if (found.length) return found;
    const pages = this.input.pages.filter((p) => !opts.pageTypes || opts.pageTypes.includes(p.pageType));
    for (const p of pages) {
      const excerpt = passageAround(p.text, cues);
      if (!excerpt) continue;
      const location = `${p.url} - passage cited by the analyst`;
      const hash = createHash("sha256").update(`text_excerpt|${location}|${excerpt}`).digest("hex").slice(0, 40);
      const dup = this.added.find((a) => a.hash === hash);
      if (dup) return [dup.ref];
      const np: NewPassage = { ref: `E${this.nextRef++}`, pageId: p.id, location, excerpt, hash };
      this.added.push(np);
      this.evNorm.push({ e: { ref: np.ref, kind: "text_excerpt", location, excerpt, pageId: p.id, confidential: false }, n: norm(excerpt) });
      return [np.ref];
    }
    return [];
  }

  /** Text of a ref (existing or newly added). */
  text(ref: string): string | undefined {
    return this.evNorm.find((x) => x.e.ref === ref)?.e.excerpt;
  }
}
