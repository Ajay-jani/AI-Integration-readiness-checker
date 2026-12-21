import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { assessments, businessProfiles, evidence, findingEvidence, findings, leads, opportunities, pages } from "@/lib/db/schema";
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
    db.select({ id: pages.id, url: pages.finalUrl }).from(pages).where(eq(pages.assessmentId, id)),
  ]);
  const unlocked = Boolean(lead) || Boolean(opts.forceUnlock);
  let cards: FeatureCard[] = [];
  let cardCount = 0;
  if (opRows.length) {
    const ev = await db
      .select({ id: evidence.id, ref: evidence.ref, kind: evidence.kind, pageId: evidence.pageId, confidential: evidence.confidential })
      .from(evidence)
      .where(eq(evidence.assessmentId, id));
    const links = ev.length
      ? await db
          .select({ evidenceId: findingEvidence.evidenceId, label: findings.label })
          .from(findingEvidence)
          .innerJoin(findings, eq(findings.id, findingEvidence.findingId))
          .where(inArray(findingEvidence.evidenceId, ev.map((e) => e.id)))
      : [];
    const evText = friendlyEvidence(ev, links, new Map(pageRows.map((p) => [p.id, p.url])));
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

/**
 * Visitors see WHY an idea fits in plain words ("We found: Contact form", "Your Experiences page"), never raw
 * page text or code. Built from the same verified evidence refs the card cites; confidential evidence is skipped.
 * Found-on-site signals are listed before pages.
 */
export function friendlyEvidence(
  ev: { id: string; ref: string; kind: string; pageId: string | null; confidential: boolean }[],
  links: { evidenceId: string; label: string }[],
  pageUrl: Map<string, string>,
): Map<string, string> {
  const labelsByEvidence = new Map<string, string[]>();
  for (const l of links) labelsByEvidence.set(l.evidenceId, [...(labelsByEvidence.get(l.evidenceId) ?? []), l.label]);
  const found: [string, string][] = [];
  const other: [string, string][] = [];
  for (const e of ev) {
    if (e.confidential) continue;
    const labels = labelsByEvidence.get(e.id);
    if (labels?.length) found.push([e.ref, `We found: ${labels[0]}`]);
    else if (e.kind === "sitemap") other.push([e.ref, "Your sitemap (the list of your pages)"]);
    else if (e.pageId && pageUrl.get(e.pageId)) other.push([e.ref, pageName(pageUrl.get(e.pageId)!)]);
    else if (e.kind === "form") other.push([e.ref, "A form on your site"]);
  }
  return new Map([...other, ...found]); // later entries win on duplicate refs: a found signal beats a page name
}

/** "https://site.com/plan-your-visit/" -> "Your Plan your visit page"; "/" -> "Your home page". */
export function pageName(url: string): string {
  let path = "/";
  try {
    path = new URL(url).pathname;
  } catch {}
  const last = decodeURIComponent(path).split("/").filter(Boolean).pop();
  if (!last || /^(index|home|default)(\.[a-z0-9]{2,5})?$/i.test(last)) return "Your home page";
  const words = last.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim();
  if (!words || /^\d+$/.test(words)) return "A page on your site";
  return `Your ${words.charAt(0).toUpperCase()}${words.slice(1).toLowerCase()} page`;
}
