import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, notExists, notInArray, or, sql } from "drizzle-orm";
import { env } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { assessments, leads } from "@/lib/db/schema";

/**
 * Keeps the free-tier database small (Neon free = 0.5 GB; one scan stores ~0.4 MB of pages and evidence).
 * Deletes, together with all their rows (every table cascades from `assessments`):
 *  - public scans whose visitor never left their details, after UNCLAIMED_DAYS (the team only follows up on leads);
 *  - failed scans without a lead, after FAILED_DAYS.
 * Leads and admin (team) scans are never deleted here; the team deletes those by hand in /admin.
 * The privacy page states these periods: keep them in step.
 */
export const UNCLAIMED_DAYS = 14;
export const FAILED_DAYS = 7;
const RUN_EVERY_MS = 6 * 3600 * 1000;

const g = globalThis as unknown as { __lastPrune?: number };

/** Runs at most once per 6 h per server instance; cheap and idempotent, so overlapping instances are harmless. */
export async function pruneOldScans(now = Date.now()): Promise<number> {
  if (g.__lastPrune && now - g.__lastPrune < RUN_EVERY_MS) return 0;
  g.__lastPrune = now;
  const db = await getDb();
  const noLead = notExists(db.select({ x: sql`1` }).from(leads).where(eq(leads.assessmentId, assessments.id)));
  const deleted = await db
    .delete(assessments)
    .where(
      and(
        noLead,
        or(
          and(eq(assessments.origin, "public"), lt(assessments.createdAt, new Date(now - UNCLAIMED_DAYS * 86_400_000))),
          and(eq(assessments.status, "failed"), lt(assessments.createdAt, new Date(now - FAILED_DAYS * 86_400_000))),
        ),
      ),
    )
    .returning({ id: assessments.id });
  if (deleted.length) console.info(`[housekeeping] deleted ${deleted.length} old scan(s) without a lead`);
  return deleted.length;
}

/**
 * A run older than this has been stopped by the server's time limit (see getProgress). Inline runs live at most 300 s
 * (maxDuration), so nobody waits longer than 5.5 minutes; Inngest runs in steps and may take longer.
 */
export const staleRunMs = () => (env().PIPELINE_RUNNER === "inline" ? 5.5 : 12) * 60_000;

/** Only finished (or stalled) scans may be moved or deleted: a running analysis is still writing rows for its scan. */
const settled = () => or(notInArray(assessments.status, ["queued", "running"]), lt(assessments.createdAt, new Date(Date.now() - staleRunMs())));

/** Admin: hides scans from the list. Nothing is deleted. Returns the ids that were really moved. */
export async function trashScans(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db
    .update(assessments)
    .set({ trashedAt: new Date() })
    .where(and(inArray(assessments.id, ids), isNull(assessments.trashedAt), settled()))
    .returning({ id: assessments.id });
  return rows.map((r) => r.id);
}

/** Puts scans back in the list. Also called when a visitor leaves details on a trashed scan, so no lead is missed. */
export async function restoreScans(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db
    .update(assessments)
    .set({ trashedAt: null })
    .where(and(inArray(assessments.id, ids), isNotNull(assessments.trashedAt)))
    .returning({ id: assessments.id });
  return rows.map((r) => r.id);
}

/** Admin: permanently deletes scans and everything attached (pages, evidence, report, lead: all tables cascade). */
export async function deleteScans(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.delete(assessments).where(and(inArray(assessments.id, ids), settled())).returning({ id: assessments.id });
  if (rows.length) console.info(`[housekeeping] an admin permanently deleted ${rows.length} scan(s)`);
  return rows.map((r) => r.id);
}
