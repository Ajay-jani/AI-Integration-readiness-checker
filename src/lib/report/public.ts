import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { assessments, businessProfiles, evidence, leads, opportunities, pages } from "@/lib/db/schema";
import { OBJECTIVES, type ObjectiveId } from "@/lib/intel/objectives";
import type { Readiness } from "@/lib/scoring/readiness";
import { selectFeatureCards, type FeatureCard } from "./feature-cards";

/**
 * Everything the visitor sees, built from verified data only. Feature cards are included only once the lead
 * step is complete (the report is "held" until then); the score and signals are shown as a preview before.
 */
export interface PublicReport {
  id: string;
  url: string;
  host: string;
  status: string;
  error: string | null;
  createdAt: Date;
  completedAt: Date | null;
  businessName: string | null;
  objectiveLabel: string | null;
  businessType: string | null;
  pagesAnalysed: number;
  readiness: Readiness | null;
  cardCount: number;
  cards: FeatureCard[]; // empty until unlocked
  unlocked: boolean;
  lead: { name: string; email: string; emailStatus: string; walkthroughRequested: boolean } | null;
}

export async function getPublicReport(id: string, opts: { forceUnlock?: boolean } = {}): Promise<PublicReport | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) return null;
  const [[lead], [profile], opRows, pageRows] = await Promise.all([
    db.select().from(leads).where(eq(leads.assessmentId, id)),
    db.select({ data: businessProfiles.data }).from(businessProfiles).where(eq(businessProfiles.assessmentId, id)),
    db.select().from(opportunities).where(eq(opportunities.assessmentId, id)),
    db.select({ id: pages.id }).from(pages).where(eq(pages.assessmentId, id)),
  ]);
  const unlocked = Boolean(lead) || Boolean(opts.forceUnlock);
  let cards: FeatureCard[] = [];
  let cardCount = 0;
  if (opRows.length) {
    const ev = await db.select({ ref: evidence.ref, excerpt: evidence.excerpt, confidential: evidence.confidential }).from(evidence).where(eq(evidence.assessmentId, id));
    const evText = new Map(ev.filter((e) => !e.confidential).map((e) => [e.ref, e.excerpt]));
    const all = selectFeatureCards(opRows, evText, a.objective);
    cardCount = all.length;
    cards = unlocked ? all : [];
  }
  return {
    id: a.id,
    url: a.targetUrl,
    host: a.host,
    status: a.status,
    error: a.error,
    createdAt: a.createdAt,
    completedAt: a.completedAt,
    businessName: ((profile?.data as { businessName?: string | null } | undefined)?.businessName ?? null) || null,
    objectiveLabel: a.objective ? (OBJECTIVES[a.objective as ObjectiveId]?.label ?? null) : null,
    businessType: a.businessType,
    pagesAnalysed: pageRows.length,
    readiness: (a.readiness as unknown as Readiness | null) ?? null,
    cardCount,
    cards,
    unlocked,
    lead: lead ? { name: lead.name, email: lead.email, emailStatus: lead.emailStatus, walkthroughRequested: Boolean(lead.walkthroughRequestedAt) } : null,
  };
}
