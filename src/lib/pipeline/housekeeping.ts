import "server-only";
import { and, eq, lt, notExists, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { assessments, leads } from "@/lib/db/schema";

/**
 * Keeps the free-tier database small (Neon free = 0.5 GB; one scan stores ~0.4 MB of pages and evidence).
 * Deletes, together with all their rows (every table cascades from `assessments`):
 *  - public scans whose visitor never left their details, after UNCLAIMED_DAYS (nobody can open them any more:
 *    the full report needs a lead, and the team only follows up on leads);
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

/** Deletes one scan and everything attached to it (pages, evidence, report, lead). Admin action only. */
export async function deleteAssessment(id: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db.delete(assessments).where(eq(assessments.id, id)).returning({ id: assessments.id });
  return rows.length > 0;
}
