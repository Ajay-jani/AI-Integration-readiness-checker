import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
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
import { staleRunMs } from "@/lib/pipeline/housekeeping";
import { defaultWorkspaceId } from "@/lib/pipeline/service";
import { cleanText } from "./public-names";

/** Read models for the UI. Everything displayed comes from stored assessment data - no invented metrics. */

export const LIST_LIMIT = 100;

/** The admin list (newest first), or the trash (last removed first). */
export async function listAssessmentSummaries({ trashed = false } = {}) {
  const db = await getDb();
  const ws = await defaultWorkspaceId();
  const rows = await db
    .select()
    .from(assessments)
    .where(and(eq(assessments.workspaceId, ws), trashed ? isNotNull(assessments.trashedAt) : isNull(assessments.trashedAt)))
    .orderBy(desc(trashed ? assessments.trashedAt : assessments.createdAt))
    .limit(LIST_LIMIT);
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
    const stalled = (r.status === "queued" || r.status === "running") && Date.now() - r.createdAt.getTime() > staleRunMs();
    return {
      ...r,
      status: stalled ? ("failed" as const) : r.status, // as getProgress does when the scan is opened
      opportunities: ops.reduce((s, o) => s + o.n, 0),
      ready: ops.filter((o) => o.feasibility === "ready").reduce((s, o) => s + o.n, 0),
      pages: pageCounts.find((p) => p.assessmentId === r.id)?.n ?? 0,
      lead: leadRows.find((l) => l.assessmentId === r.id) ?? null,
    };
  });
}

export async function countTrashed(): Promise<number> {
  const db = await getDb();
  const ws = await defaultWorkspaceId();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(assessments).where(and(eq(assessments.workspaceId, ws), isNotNull(assessments.trashedAt)));
  return n;
}

/** Roughly how many bytes each scan takes: page text and evidence, which are nearly all of it. */
export async function scanSizes(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const db = await getDb();
  const [p, e] = await Promise.all([
    db.select({ id: pages.assessmentId, n: sql<number>`sum(pg_column_size(${pages.text}) + pg_column_size(${pages.extracted}))::int` }).from(pages).where(inArray(pages.assessmentId, ids)).groupBy(pages.assessmentId),
    db.select({ id: evidence.assessmentId, n: sql<number>`sum(pg_column_size(${evidence.excerpt}) + pg_column_size(${evidence.location}) + 200)::int` }).from(evidence).where(inArray(evidence.assessmentId, ids)).groupBy(evidence.assessmentId),
  ]);
  for (const r of [...p, ...e]) out.set(r.id, (out.get(r.id) ?? 0) + r.n);
  return out;
}

export async function getProgress(id: string) {
  const db = await getDb();
  const [a] = await db.select({ status: assessments.status, error: assessments.error, host: assessments.host, createdAt: assessments.createdAt }).from(assessments).where(eq(assessments.id, id));
  if (!a) return null;
  // A serverless function can be stopped at its time limit; never leave a run "running" forever.
  if ((a.status === "queued" || a.status === "running") && Date.now() - a.createdAt.getTime() > staleRunMs()) {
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

export type ScanProgress = NonNullable<Awaited<ReturnType<typeof getProgress>>>;

/** What a visitor's browser may receive: which step is running, never the technical messages (provider names, limits, errors). */
export const publicProgress = (p: ScanProgress): ScanProgress => ({ ...p, error: null, stages: p.stages.map((s) => ({ ...s, message: null })) });

export type EvidenceItem = { id: string; ref: string; kind: string; location: string; excerpt: string; confidential: boolean };

export async function getAssessmentView(id: string) {
  const db = await getDb();
  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) return null;

  const [runs, srcs, pageRows, evRows, findingRows, profileRows, opRows, qRows, reportRows, usage, leadRows] = await Promise.all([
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
    db.select().from(leads).where(eq(leads.assessmentId, id)),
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
    profile: cleanText(profileRows[0] ?? null),
    opportunities: cleanText(opRows).sort((x, y) => (x.rank ?? 999) - (y.rank ?? 999)),
    notRecommended: cleanText(oppStats.notRecommended ?? []),
    aiIntegrationAdvisable: oppStats.aiIntegrationAdvisable,
    overallRationale: cleanText(oppStats.overallRationale),
    questions: cleanText(qRows),
    report: reportRows[0] ?? null,
    usage: usage[0],
    /** Personal data: for the signed-in team's screen only. */
    lead: leadRows[0] ?? null,
    feasibilityCounts: (["ready", "with_prerequisites", "needs_discovery", "not_recommended"] as Feasibility[]).map((f) => ({ feasibility: f, count: opRows.filter((o) => o.feasibility === f).length })),
  };
}

export type AssessmentView = NonNullable<Awaited<ReturnType<typeof getAssessmentView>>>;
