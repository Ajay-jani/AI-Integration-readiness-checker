import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { assessments, businessProfiles, evidence, findingEvidence, findings, leads, opportunities, pages, sources } from "@/lib/db/schema";
import { OBJECTIVES, type ObjectiveId } from "@/lib/intel/objectives";
import type { Readiness } from "@/lib/scoring/readiness";
import { selectFeatureCards, type FeatureCard } from "./feature-cards";
import { pageName, cleanText } from "./public-names";

export { pageName };

/**
 * Everything the visitor sees, built from verified data only. The score and the ideas are open to everyone with the
 * link; name and email are asked for afterwards, for the PDF and the follow-up.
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
  /** Size of the site according to its own sitemap; a minimum when complete is false. Null without a sitemap. */
  sitemap: { urlCount: number; complete: boolean } | null;
  readiness: Readiness | null;
  cards: FeatureCard[];
  /** The scan was stopped before the ideas were ready: say so, instead of "we found none". */
  ideasUnfinished: boolean;
  /** The PDF may be downloaded: details were left, or a team member is signed in. */
  pdfReady: boolean;
  lead: { name: string; email: string; emailStatus: string; walkthroughRequested: boolean } | null;
}

export async function getPublicReport(id: string, opts: { team?: boolean } = {}): Promise<PublicReport | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) return null;
  const [[lead], [profile], opRows, pageRows, [site]] = await Promise.all([
    db.select().from(leads).where(eq(leads.assessmentId, id)),
    db.select({ data: businessProfiles.data }).from(businessProfiles).where(eq(businessProfiles.assessmentId, id)),
    db.select().from(opportunities).where(eq(opportunities.assessmentId, id)),
    db.select({ id: pages.id, url: pages.finalUrl }).from(pages).where(eq(pages.assessmentId, id)),
    db.select({ metadata: sources.metadata }).from(sources).where(and(eq(sources.assessmentId, id), eq(sources.kind, "website"))),
  ]);
  const map = (site?.metadata as { sitemap?: { found: boolean; urlCount: number; complete?: boolean } } | undefined)?.sitemap;
  let cards: FeatureCard[] = [];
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
          // "Text built by JavaScript" is a limit of our reading, not a reason for an idea
          .where(and(inArray(findingEvidence.evidenceId, ev.map((e) => e.id)), ne(findings.category, "limitation")))
      : [];
    const evText = friendlyEvidence(ev, links, new Map(pageRows.map((p) => [p.id, p.url])));
    cards = selectFeatureCards(cleanText(opRows), evText, a.objective);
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
    // Older scans have no "complete": their count was cut off, so it is a minimum.
    sitemap: map?.found ? { urlCount: map.urlCount, complete: map.complete === true } : null,
    readiness: (a.readiness as unknown as Readiness | null) ?? null,
    cards,
    ideasUnfinished: a.status === "failed" && !cards.length,
    pdfReady: Boolean(lead) || Boolean(opts.team),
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
