import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

// A throwaway embedded database with the real migrations (set before the DB client reads its settings).
const dir = mkdtempSync(path.join(os.tmpdir(), "hk-test-"));
process.env.DATABASE_URL = `pglite:${path.join(dir, "db")}`;

const DAY = 86_400_000;

describe("housekeeping (free-tier storage)", () => {
  let db: Awaited<ReturnType<typeof import("@/lib/db/client").getDb>>;
  let schema: typeof import("@/lib/db/schema");
  let hk: typeof import("@/lib/pipeline/housekeeping");
  let ws: string;

  beforeAll(async () => {
    db = await (await import("@/lib/db/client")).getDb();
    schema = await import("@/lib/db/schema");
    hk = await import("@/lib/pipeline/housekeeping");
    const [w] = await db.insert(schema.workspaces).values({ name: "Test" }).returning();
    ws = w.id;
  }, 60_000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  async function scan(o: { daysOld: number; origin: "public" | "admin"; status?: "completed" | "failed"; lead?: boolean; score?: number | null }) {
    const [a] = await db
      .insert(schema.assessments)
      .values({
        workspaceId: ws,
        targetUrl: "https://example.com/",
        host: "example.com",
        origin: o.origin,
        status: o.status ?? "completed",
        readinessScore: o.score === undefined ? 50 : o.score,
        config: { maxPages: 3, llmProvider: "none", llmModel: "none", respectRobots: true },
        createdAt: new Date(Date.now() - o.daysOld * DAY),
      })
      .returning({ id: schema.assessments.id });
    if (o.lead) {
      await db.insert(schema.leads).values({ assessmentId: a.id, name: "[NAME]", email: "lead@example.com", consent: true, consentText: "ok", consentAt: new Date() });
    }
    return a.id;
  }

  it("deletes only old lead-less public scans and old failed scans; keeps leads and team scans", async () => {
    const oldUnclaimed = await scan({ daysOld: hk.UNCLAIMED_DAYS + 1, origin: "public" });
    const freshUnclaimed = await scan({ daysOld: 1, origin: "public" });
    const oldWithLead = await scan({ daysOld: 90, origin: "public", lead: true });
    const oldTeamScan = await scan({ daysOld: 90, origin: "admin" });
    const oldFailedTeam = await scan({ daysOld: hk.FAILED_DAYS + 1, origin: "admin", status: "failed" });
    const oldFailedWithLead = await scan({ daysOld: 30, origin: "public", status: "failed", lead: true });

    expect(await hk.pruneOldScans()).toBe(2);
    const left = new Set((await db.select({ id: schema.assessments.id }).from(schema.assessments)).map((r) => r.id));
    expect(left.has(oldUnclaimed)).toBe(false);
    expect(left.has(oldFailedTeam)).toBe(false);
    for (const kept of [freshUnclaimed, oldWithLead, oldTeamScan, oldFailedWithLead]) expect(left.has(kept)).toBe(true);
    expect(await db.select().from(schema.leads)).toHaveLength(2);

    // Throttled: a second call within 6 h does nothing.
    await scan({ daysOld: 60, origin: "public" });
    expect(await hk.pruneOldScans()).toBe(0);
  });

  it("trash hides a scan from the list without deleting it, and restore brings it back", async () => {
    const q = await import("@/lib/report/queries");
    const svc = await import("@/lib/pipeline/service");
    const { eq } = await import("drizzle-orm");
    const id = await scan({ daysOld: 0, origin: "public", lead: true });
    await db.update(schema.assessments).set({ workspaceId: await svc.defaultWorkspaceId() }).where(eq(schema.assessments.id, id));
    const listed = async (trashed: boolean) => (await q.listAssessmentSummaries({ trashed })).some((r) => r.id === id);

    expect(await hk.trashScans([id])).toEqual([id]);
    expect(await hk.trashScans([id])).toEqual([]); // already there
    expect([await listed(false), await listed(true), await q.countTrashed()]).toEqual([false, true, 1]);
    expect(await db.select().from(schema.leads).where(eq(schema.leads.assessmentId, id))).toHaveLength(1);

    expect(await hk.restoreScans([id])).toEqual([id]);
    expect([await listed(false), await listed(true), await q.countTrashed()]).toEqual([true, false, 0]);
  });

  it("a visitor who leaves details on a trashed scan brings it back to the list", async () => {
    const { saveLead } = await import("@/lib/leads/service");
    const { eq } = await import("drizzle-orm");
    const id = await scan({ daysOld: 0, origin: "public" });
    await hk.trashScans([id]);
    await saveLead(id, { name: "[NAME]", email: "back@example.com" });
    const [a] = await db.select().from(schema.assessments).where(eq(schema.assessments.id, id));
    expect(a.trashedAt).toBeNull();
    // Nothing could be read, so there is no score and no report to send
    const unread = await scan({ daysOld: 0, origin: "public", score: null });
    await expect(saveLead(unread, { name: "[NAME]", email: "back@example.com" })).rejects.toThrow(/no report/);
  });

  it("deleteScans removes the chosen scans with every attached row, and nothing else", async () => {
    const { eq, getTableColumns, is } = await import("drizzle-orm");
    const { PgTable } = await import("drizzle-orm/pg-core");
    const [gone, kept] = [await scan({ daysOld: 0, origin: "public", lead: true }), await scan({ daysOld: 0, origin: "public", lead: true })];
    for (const assessmentId of [gone, kept]) {
      const [src] = await db.insert(schema.sources).values({ assessmentId, kind: "website", label: "Site" }).returning();
      const [page] = await db.insert(schema.pages).values({ assessmentId, sourceId: src.id, url: "https://example.com/", finalUrl: "https://example.com/", httpStatus: 200, contentType: "text/html", bytes: 10, contentHash: "h", text: "Hello", fetchedAt: new Date() }).returning();
      const [ev] = await db.insert(schema.evidence).values({ assessmentId, ref: "E1", sourceId: src.id, pageId: page.id, kind: "text_excerpt", location: "/", excerpt: "Hello", hash: "h" }).returning();
      const [f] = await db.insert(schema.findings).values({ assessmentId, type: "technology", key: "k", label: "K", category: "c", certainty: "confirmed", confidence: 1, method: "rule:k@1" }).returning();
      await db.insert(schema.findingEvidence).values({ findingId: f.id, evidenceId: ev.id });
      await db.insert(schema.stageRuns).values({ assessmentId, stage: "discover" });
      await db.insert(schema.businessProfiles).values({ assessmentId, sufficiency: "sufficient", data: {} });
      await db.insert(schema.opportunities).values({ assessmentId, categoryId: "c", title: "t", data: {} });
      await db.insert(schema.questions).values({ assessmentId, stage: "business", question: "q", why: "w" });
      await db.insert(schema.reports).values({ assessmentId, narrative: {} });
      await db.insert(schema.llmCalls).values({ assessmentId, stage: "s", provider: "p", model: "m", promptId: "p", promptVersion: "1", latencyMs: 1, status: "ok" });
    }
    const { scanSizes } = await import("@/lib/report/queries");
    expect((await scanSizes([gone])).get(gone)).toBeGreaterThan(0);

    expect(await hk.deleteScans([gone])).toEqual([gone]);
    expect(await hk.deleteScans([gone])).toEqual([]);
    // Every table that points at a scan, so a table added later is checked too
    const tables = Object.values(schema).filter((t) => is(t, PgTable) && "assessmentId" in getTableColumns(t)) as (typeof schema.leads)[];
    expect(tables.length).toBeGreaterThanOrEqual(11);
    for (const t of tables) {
      expect(await db.select({ x: t.assessmentId }).from(t).where(eq(t.assessmentId, gone))).toHaveLength(0);
      expect(await db.select({ x: t.assessmentId }).from(t).where(eq(t.assessmentId, kept))).toHaveLength(1);
    }
    expect(await db.select().from(schema.findingEvidence)).toHaveLength(1);
  });

  it("never trashes or deletes a scan that is still running, unless it has stalled", async () => {
    const { eq } = await import("drizzle-orm");
    const [live, stalled] = [await scan({ daysOld: 0, origin: "public" }), await scan({ daysOld: 1, origin: "public" })];
    for (const id of [live, stalled]) await db.update(schema.assessments).set({ status: "running" }).where(eq(schema.assessments.id, id));
    expect(await hk.trashScans([live])).toEqual([]);
    expect(await hk.deleteScans([live, stalled])).toEqual([stalled]);
  });
});
