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

  async function scan(o: { daysOld: number; origin: "public" | "admin"; status?: "completed" | "failed"; lead?: boolean }) {
    const [a] = await db
      .insert(schema.assessments)
      .values({
        workspaceId: ws,
        targetUrl: "https://example.com/",
        host: "example.com",
        origin: o.origin,
        status: o.status ?? "completed",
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

  it("deleteAssessment removes the scan together with its lead", async () => {
    const id = await scan({ daysOld: 0, origin: "public", lead: true });
    expect(await hk.deleteAssessment(id)).toBe(true);
    const { eq } = await import("drizzle-orm");
    expect(await db.select().from(schema.leads).where(eq(schema.leads.assessmentId, id))).toHaveLength(0);
    expect(await hk.deleteAssessment(id)).toBe(false);
  });
});
