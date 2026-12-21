import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  assessments,
  businessProfiles,
  leads,
  evidence,
  findingEvidence,
  findings,
  llmCalls,
  opportunities,
  pages,
  questions,
  reports,
  sources,
  stageRuns,
  STAGES,
  type Feasibility,
} from "@/lib/db/schema";
import { defaultWorkspaceId } from "@/lib/pipeline/service";

/** Read models for the UI. Everything displayed comes from stored assessment data — no invented metrics. */

export async function listAssessmentSummaries() {
  const db = await getDb();
  const ws = await defaultWorkspaceId();
  const rows = await db.select().from(assessments).where(eq(assessments.workspaceId, ws)).orderBy(desc(assessments.createdAt)).limit(100);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const opCounts = await db
    .select({ assessmentId: opportunities.assessmentId, feasibility: opportunities.feasibility, n: sql<number>`count(*)::int` })
    .from(opportunities)
    .where(inArray(opportunities.assessmentId, ids))
    .groupBy(opportunities.assessmentId, opportunities.feasibility);
  const pageCounts = await db
    .select({ assessmentId: pages.assessmentId, n: sql<number>`count(*)::int` })
    .from(pages)
    .where(inArray(pages.assessmentId, ids))
    .groupBy(pages.assessmentId);
  const leadRows = await db.select().from(leads).where(inArray(leads.assessmentId, ids));
  return rows.map((r) => {
    const ops = opCounts.filter((o) => o.assessmentId === r.id);
    return {
      ...r,
      opportunities: ops.reduce((s, o) => s + o.n, 0),
      ready: ops.filter((o) => o.feasibility === "ready").reduce((s, o) => s + o.n, 0),
      pages: pageCounts.find((p) => p.assessmentId === r.id)?.n ?? 0,
      lead: leadRows.find((l) => l.assessmentId === r.id) ?? null,
    };
  });
}

const STALE_RUN_MS = 7 * 60_000;

export async function getProgress(id: string) {
  const db = await getDb();
  const [a] = await db.select({ status: assessments.status, error: assessments.error, host: assessments.host, createdAt: assessments.createdAt }).from(assessments).where(eq(assessments.id, id));
  if (!a) return null;
  // A serverless function can be stopped at its time limit; never leave a run "running" forever.
  if ((a.status === "queued" || a.status === "running") && Date.now() - a.createdAt.getTime() > STALE_RUN_MS) {
    const message = "The analysis stopped before finishing (server time limit). Please start it again, or choose fewer pages.";
    await db.update(assessments).set({ status: "failed", error: message }).where(eq(assessments.id, id));
    a.status = "failed";
    a.error = message;
  }
  const runs = await db.select().from(stageRuns).where(eq(stageRuns.assessmentId, id));
  const order = new Map(STAGES.map((s, i) => [s, i]));
  return {
    status: a.status,
    error: a.error,
    host: a.host,
    stages: runs
      .sort((x, y) => order.get(x.stage)! - order.get(y.stage)!)
      .map((r) => ({ stage: r.stage, status: r.status, message: r.message, startedAt: r.startedAt?.toISOString() ?? null, finishedAt: r.finishedAt?.toISOString() ?? null })),
  };
}

export type EvidenceItem = { id: string; ref: string; kind: string; location: string; excerpt: string; confidential: boolean };

export async function getAssessmentView(id: string) {
  const db = await getDb();
  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) return null;

  const [runs, srcs, pageRows, evRows, findingRows, profileRows, opRows, qRows, reportRows, usage] = await Promise.all([
    db.select().from(stageRuns).where(eq(stageRuns.assessmentId, id)),
    db.select().from(sources).where(eq(sources.assessmentId, id)),
    db.select({ id: pages.id, url: pages.finalUrl, title: pages.title, pageType: pages.pageType, httpStatus: pages.httpStatus, truncated: pages.truncated }).from(pages).where(eq(pages.assessmentId, id)),
    db.select({ id: evidence.id, ref: evidence.ref, kind: evidence.kind, location: evidence.location, excerpt: evidence.excerpt, confidential: evidence.confidential }).from(evidence).where(eq(evidence.assessmentId, id)),
    db.select().from(findings).where(eq(findings.assessmentId, id)),
    db.select().from(businessProfiles).where(eq(businessProfiles.assessmentId, id)),
    db.select().from(opportunities).where(eq(opportunities.assessmentId, id)),
    db.select().from(questions).where(eq(questions.assessmentId, id)),
    db.select().from(reports).where(eq(reports.assessmentId, id)).orderBy(desc(reports.createdAt)).limit(1),
    db
      .select({ calls: sql<number>`count(*)::int`, input: sql<number>`coalesce(sum(${llmCalls.inputTokens}),0)::int`, output: sql<number>`coalesce(sum(${llmCalls.outputTokens}),0)::int` })
      .from(llmCalls)
      .where(eq(llmCalls.assessmentId, id)),
  ]);

  const fe = findingRows.length
    ? await db.select().from(findingEvidence).where(inArray(findingEvidence.findingId, findingRows.map((f) => f.id)))
    : [];
  const refById = new Map(evRows.map((e) => [e.id, e.ref]));
  const refsFor = (findingId: string) => fe.filter((x) => x.findingId === findingId).map((x) => refById.get(x.evidenceId)!).filter(Boolean).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));

  const sortedEvidence = evRows.sort((x, y) => Number(x.ref.slice(1)) - Number(y.ref.slice(1)));
  const stage = (s: string) => runs.find((r) => r.stage === s);
  const oppStats = (stage("opportunities")?.stats ?? {}) as { notRecommended?: { categoryId: string; reason: string }[]; aiIntegrationAdvisable?: boolean; overallRationale?: string };

  return {
    assessment: a,
    stages: runs,
    sources: srcs,
    pages: pageRows,
    evidence: sortedEvidence as EvidenceItem[],
    technologies: findingRows.filter((f) => f.type === "technology").map((f) => ({ ...f, refs: refsFor(f.id) })).sort((x, y) => y.confidence - x.confidence),
    capabilities: findingRows.filter((f) => f.type === "capability").map((f) => ({ ...f, refs: refsFor(f.id) })),
    profile: profileRows[0] ?? null,
    opportunities: opRows.sort((x, y) => (x.rank ?? 999) - (y.rank ?? 999)),
    notRecommended: oppStats.notRecommended ?? [],
    aiIntegrationAdvisable: oppStats.aiIntegrationAdvisable,
    overallRationale: oppStats.overallRationale,
    questions: qRows,
    report: reportRows[0] ?? null,
    usage: usage[0],
    feasibilityCounts: (["ready", "with_prerequisites", "needs_discovery", "not_recommended"] as Feasibility[]).map((f) => ({ feasibility: f, count: opRows.filter((o) => o.feasibility === f).length })),
  };
}

export type AssessmentView = NonNullable<Awaited<ReturnType<typeof getAssessmentView>>>;
