import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { after } from "next/server";
import { env } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { assessments, sources, stageRuns, STAGES, workspaces } from "@/lib/db/schema";
import { getProvider } from "@/lib/llm";
import { BlockedUrlError, parseTargetUrl, validateOutboundUrl } from "@/lib/security/url-guard";
import { documentEvidence, MAX_DOCUMENT_CHARS } from "@/lib/sources/documents/adapter";
import { OBJECTIVES } from "@/lib/intel/objectives";
import { rateLimitMessage } from "@/lib/security/rate-limit";
import { storeEvidence } from "./evidence-store";
import { pruneOldScans } from "./housekeeping";

export interface CreateAssessmentInput {
  url: string;
  context?: string;
  documentText?: string;
  documentLabel?: string;
  maxPages?: number;
  businessType?: string;
  objective?: string;
  /** "public" scans from the website tool are rate-limited per visitor; "admin" scans are not. */
  origin?: "public" | "admin";
  /** Salted hash of the visitor IP (public scans). */
  ipHash?: string;
}

export class UserInputError extends Error {}
export class RateLimitedError extends UserInputError {}

const DEFAULT_WORKSPACE = "Encircle";

/** Single-workspace for now; the schema is multi-workspace ready (see docs/DECISIONS/0004-access-and-tenancy.md). */
export async function defaultWorkspaceId(): Promise<string> {
  const db = await getDb();
  const [w] = await db.select().from(workspaces).where(eq(workspaces.name, DEFAULT_WORKSPACE));
  if (w) return w.id;
  const [created] = await db.insert(workspaces).values({ name: DEFAULT_WORKSPACE }).returning();
  return created.id;
}

export async function createAssessment(input: CreateAssessmentInput, opts: { dispatch?: boolean } = {}): Promise<string> {
  const e = env();
  let url: URL;
  try {
    url = parseTargetUrl(input.url);
    await validateOutboundUrl(url); // early DNS check => clear error before queueing
  } catch (err) {
    if (err instanceof BlockedUrlError) throw new UserInputError(err.message);
    throw err;
  }
  const context = input.context?.trim().slice(0, 4000) || null;
  const doc = input.documentText?.trim();
  if (doc && doc.length > MAX_DOCUMENT_CHARS) throw new UserInputError(`Documentation is limited to ${MAX_DOCUMENT_CHARS.toLocaleString()} characters.`);

  const db = await getDb();
  const workspaceId = await defaultWorkspaceId();
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(assessments)
    .where(and(eq(assessments.workspaceId, workspaceId), gte(assessments.createdAt, since)));
  if (count >= e.DAILY_ASSESSMENT_LIMIT) throw new UserInputError(`The scanner is very busy today (daily limit reached). Please try again tomorrow.`);
  if (input.origin === "public" && input.ipHash) {
    const hourAgo = new Date(Date.now() - 3600 * 1000);
    const [{ recent }] = await db
      .select({ recent: sql<number>`count(*)::int` })
      .from(assessments)
      .where(and(eq(assessments.ipHash, input.ipHash), gte(assessments.createdAt, hourAgo)));
    if (recent >= e.SCANS_PER_HOUR_PER_VISITOR) throw new RateLimitedError(rateLimitMessage(e.SCANS_PER_HOUR_PER_VISITOR));
  }

  const provider = getProvider();
  const maxPages = Math.min(Math.max(input.maxPages ?? e.CRAWL_MAX_PAGES, 3), e.CRAWL_MAX_PAGES);
  const [a] = await db
    .insert(assessments)
    .values({
      workspaceId,
      targetUrl: url.toString(),
      host: url.hostname.replace(/^www\./, ""),
      context,
      businessType: input.businessType?.trim().slice(0, 80) || null,
      objective: input.objective && input.objective in OBJECTIVES ? input.objective : null,
      origin: input.origin ?? "admin",
      ipHash: input.ipHash ?? null,
      config: { maxPages, llmProvider: provider?.id ?? "none", llmModel: provider?.model ?? "none", respectRobots: true },
    })
    .returning({ id: assessments.id });
  await db.insert(stageRuns).values(STAGES.map((stage) => ({ assessmentId: a.id, stage })));

  if (doc) {
    const [src] = await db
      .insert(sources)
      .values({ assessmentId: a.id, kind: "document", label: input.documentLabel?.slice(0, 80) || "Client documentation", confidential: true })
      .returning();
    await storeEvidence(db, a.id, src.id, documentEvidence(src.label, doc), true);
  }

  if (opts.dispatch !== false) {
    await dispatch(a.id);
    // Free-tier housekeeping piggybacks on real traffic (no cron needed); never delays or fails the scan.
    after(() => pruneOldScans().catch((err) => console.error("[housekeeping]", err)));
  }
  return a.id;
}

async function dispatch(id: string) {
  if (env().PIPELINE_RUNNER === "inngest") {
    const { inngest, ASSESSMENT_REQUESTED } = await import("./inngest");
    await inngest.send({ name: ASSESSMENT_REQUESTED, data: { assessmentId: id }, id: `assessment-${id}` }); // idempotency key
  } else {
    const { runPipelineInline } = await import("./runner");
    after(() => runPipelineInline(id));
  }
}

export async function listAssessments(limit = 50) {
  const db = await getDb();
  const workspaceId = await defaultWorkspaceId();
  return db.select().from(assessments).where(eq(assessments.workspaceId, workspaceId)).orderBy(desc(assessments.createdAt)).limit(limit);
}
