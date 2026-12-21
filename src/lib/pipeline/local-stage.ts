import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { assessments, evidence, findingEvidence, findings, pages, sources } from "@/lib/db/schema";
import { RULES_BY_ID } from "@/lib/detect/rules";
import { analyseBusiness } from "@/lib/intel/local/business";
import { Citer, type LocalInput, type NewPassage } from "@/lib/intel/local/citer";

/** Loads everything the local analyst needs from the database. */
export async function loadLocalInput(db: Db, assessmentId: string): Promise<LocalInput> {
  const [a] = await db.select({ host: assessments.host, objective: assessments.objective }).from(assessments).where(eq(assessments.id, assessmentId));
  const pageRows = await db
    .select({ id: pages.id, url: pages.finalUrl, pageType: pages.pageType, title: pages.title, text: pages.text, extracted: pages.extracted })
    .from(pages)
    .where(eq(pages.assessmentId, assessmentId));
  const ev = await db
    .select({ id: evidence.id, ref: evidence.ref, kind: evidence.kind, location: evidence.location, excerpt: evidence.excerpt, pageId: evidence.pageId, confidential: evidence.confidential })
    .from(evidence)
    .where(eq(evidence.assessmentId, assessmentId));
  const refById = new Map(ev.map((e) => [e.id, e.ref]));
  const fRows = await db.select().from(findings).where(eq(findings.assessmentId, assessmentId));
  const links = fRows.length ? await db.select().from(findingEvidence).where(inArray(findingEvidence.findingId, fRows.map((f) => f.id))) : [];
  const refsOf = (fid: string) => links.filter((l) => l.findingId === fid).map((l) => refById.get(l.evidenceId)).filter((r): r is string => Boolean(r));

  type X = { headings?: { text: string }[]; navLabels?: string[]; jsonLd?: { types: string[]; summary: string }[]; forms?: LocalInput["pages"][number]["forms"] };
  return {
    host: a?.host ?? "",
    objective: a?.objective ?? null,
    pages: pageRows.map((p) => {
      const x = (p.extracted ?? {}) as X;
      return { id: p.id, url: p.url, pageType: p.pageType, title: p.title, text: p.text, headings: (x.headings ?? []).map((h) => h.text), navLabels: x.navLabels ?? [], jsonLd: x.jsonLd ?? [], forms: x.forms ?? [] };
    }),
    evidence: ev.map((e) => ({ ref: e.ref, kind: e.kind, location: e.location, excerpt: e.excerpt, pageId: e.pageId, confidential: e.confidential })),
    technologies: fRows
      .filter((f) => f.type === "technology")
      .map((f) => ({ key: f.key, label: f.label, category: f.category, certainty: f.certainty, refs: refsOf(f.id), integration: RULES_BY_ID.get(f.key)?.integration ?? null, detail: f.detail })),
    capabilities: fRows.filter((f) => f.type === "capability").map((f) => ({ key: f.key, label: f.label, category: f.category, certainty: f.certainty, refs: refsOf(f.id) })),
  };
}

/** Stores passages the analyst cited from page text, with the refs it already used. */
export async function persistPassages(db: Db, assessmentId: string, added: NewPassage[]) {
  if (!added.length) return;
  const [site] = await db.select({ id: sources.id }).from(sources).where(and(eq(sources.assessmentId, assessmentId), eq(sources.kind, "website")));
  if (!site) return;
  await db
    .insert(evidence)
    .values(added.map((p) => ({ assessmentId, ref: p.ref, sourceId: site.id, pageId: p.pageId, kind: "text_excerpt" as const, location: p.location, excerpt: p.excerpt.slice(0, 1000), confidential: false, hash: p.hash })))
    .onConflictDoNothing();
}

/** Runs the business analysis; returns profile + facts + a citer whose new passages must be persisted. */
export function runLocalAnalysis(input: LocalInput) {
  const citer = new Citer(input);
  const { profile, facts } = analyseBusiness(input, citer);
  return { citer, profile, facts };
}
