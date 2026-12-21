import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { evidence } from "@/lib/db/schema";
import { evidenceHash, type EvidenceDraft } from "@/lib/sources/website/evidence";

/**
 * Inserts evidence idempotently (dedupe by content hash) and assigns sequential refs (E1, E2...).
 * Stages of one assessment run sequentially, so ref allocation does not race.
 */
export async function storeEvidence(
  db: Db,
  assessmentId: string,
  sourceId: string,
  drafts: (EvidenceDraft & { pageId?: string })[],
  confidential: boolean,
): Promise<Map<string, { id: string; ref: string }>> {
  const existing = await db
    .select({ id: evidence.id, ref: evidence.ref, hash: evidence.hash })
    .from(evidence)
    .where(eq(evidence.assessmentId, assessmentId));
  const byHash = new Map(existing.map((e) => [e.hash, { id: e.id, ref: e.ref }]));
  let next = existing.reduce((m, e) => Math.max(m, Number(e.ref.slice(1)) || 0), 0) + 1;

  const rows: (typeof evidence.$inferInsert)[] = [];
  for (const d of drafts) {
    const excerpt = d.excerpt.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, 1000);
    const hash = evidenceHash({ ...d, excerpt });
    if (byHash.has(hash)) continue;
    const row = {
      id: crypto.randomUUID(),
      assessmentId,
      ref: `E${next++}`,
      sourceId,
      pageId: d.pageId ?? null,
      kind: d.kind,
      location: d.location.slice(0, 500),
      excerpt,
      confidential,
      signal: d.signal ?? null,
      hash,
    };
    byHash.set(hash, { id: row.id, ref: row.ref });
    rows.push(row);
  }
  for (let i = 0; i < rows.length; i += 200) await db.insert(evidence).values(rows.slice(i, i + 200)).onConflictDoNothing();
  return byHash;
}

export async function evidenceByRef(db: Db, assessmentId: string) {
  const rows = await db.select().from(evidence).where(eq(evidence.assessmentId, assessmentId));
  return new Map(rows.map((r) => [r.ref, r]));
}

export async function evidenceIdsForRefs(db: Db, assessmentId: string, refs: string[]) {
  if (!refs.length) return [];
  const rows = await db.select({ id: evidence.id, ref: evidence.ref }).from(evidence).where(and(eq(evidence.assessmentId, assessmentId)));
  const set = new Set(refs);
  return rows.filter((r) => set.has(r.ref)).map((r) => r.id);
}
