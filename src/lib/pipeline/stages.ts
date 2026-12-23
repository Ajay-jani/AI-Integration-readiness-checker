import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { env } from "@/lib/config/env";
import { getDb, type Db } from "@/lib/db/client";
import {
  assessments,
  businessProfiles,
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
  type Stage,
} from "@/lib/db/schema";
import { aggregateSignals, type SignalWithEvidence } from "@/lib/detect/engine";
import { deriveCapabilities } from "@/lib/detect/capabilities";
import { CATEGORY_LABELS, RULES_BY_ID, RULESET_VERSION, type TechCategory } from "@/lib/detect/rules";
import { aiAllowedFor, callStructured, getProviderChain, InvalidModelOutputError, PolicyBlockedError, runChain, type AiStage, type CallLog } from "@/lib/llm";
import { mergeIdeas } from "@/lib/intel/merge";
import { plainIdea } from "@/lib/intel/plain-words";
import { buildOnExisting, existingChat } from "@/lib/intel/existing-tools";
import { pickWithinBudget } from "@/lib/intel/evidence-budget";
import type { LlmProvider } from "@/lib/llm/types";
import { discoverOpportunities } from "@/lib/intel/local/opportunities";
import { LOCAL_ANALYST_VERSION } from "@/lib/intel/local/taxonomy";
import { loadLocalInput, persistPassages, runLocalAnalysis } from "./local-stage";
import { CATALOGUE, CATALOGUE_VERSION } from "@/lib/intel/catalogue";
import { emptyStats, groundClaim, unsupportedRate, type GroundingStats } from "@/lib/intel/grounding";
import { businessSystemPrompt, escapeEvidence, narrativeSystemPrompt, opportunitiesSystemPrompt, PROMPT_VERSIONS } from "@/lib/intel/prompts";
import { BusinessProfileSchema, NarrativeSchema, OpportunitiesSchema, type BusinessProfile, type Narrative, type OpportunityDraft } from "@/lib/intel/schemas";
import { rankOpportunities, RUBRIC_VERSION, scoreOpportunity } from "@/lib/scoring/rubric";
import { computeReadiness, enoughToScore, READINESS_VERSION, type Readiness } from "@/lib/scoring/readiness";
import { OBJECTIVES, type ObjectiveId } from "@/lib/intel/objectives";
import { renderPage } from "@/lib/sources/website/render";
import { crawlSite } from "@/lib/sources/website/crawler";
import { pageEvidence, siteEvidence } from "@/lib/sources/website/evidence";
import { storeEvidence } from "./evidence-store";
import { createHash } from "node:crypto";

export class StageSkip extends Error {}

// ---------------------------------------------------------------------------------------------
// AI only where it is needed (AI_STAGES, default: understanding the business + recommendations). Which models do which step is
// decided in getProviderChain; how they back each other up inside Vercel's 300 s budget is in runChain. If none answers, the
// rule-based analyst (code) does.
// ---------------------------------------------------------------------------------------------
const RUN_BUDGET_MS = 270_000; // inline runs: whole pipeline must finish inside Vercel's 300 s limit
const END_RESERVE_MS = 20_000; // scoring, report and the rule-based fallback
const BUSINESS_AI_MS = 80_000; // leaves most of the run for the ideas
const COMPACT_CHARS = 20_000;

async function timeLeft(db: Db, assessmentId: string): Promise<() => number> {
  if (env().PIPELINE_RUNNER !== "inline") return () => Number.POSITIVE_INFINITY;
  const [a] = await db.select({ startedAt: assessments.startedAt, createdAt: assessments.createdAt }).from(assessments).where(eq(assessments.id, assessmentId));
  const started = (a?.startedAt ?? a?.createdAt ?? new Date()).getTime();
  return () => started + RUN_BUDGET_MS - Date.now();
}

type AiCall = { timeoutMs: number; maxAttempts: number; retryTransient: false; signal: AbortSignal };
type AiOutcome<R> = { ok: true; answers: { value: R; used: string }[]; note?: string } | { ok: false; note?: string };

async function withAiChain<R>(db: Db, assessmentId: string, stage: AiStage, fn: (p: LlmProvider, call: AiCall, maxChars: number) => Promise<R>): Promise<AiOutcome<R>> {
  if (!aiAllowedFor(stage)) return { ok: false };
  const chain = getProviderChain(stage);
  if (!chain.length) return { ok: false };
  const left = Math.min((await timeLeft(db, assessmentId))() - END_RESERVE_MS, 240_000);
  const ideas = stage === "opportunities";
  // With a paid model first, the business step may use the longer time that model needs.
  const budgetMs = ideas ? left : Math.min(left, chain[0].provider.id === "anthropic" ? 130_000 : BUSINESS_AI_MS);
  const res = await runChain(
    chain,
    (p, { compact, signal }) => {
      const timeoutMs = p.id === "anthropic" ? Math.max(120_000, env().LLM_TIMEOUT_MS) : env().LLM_TIMEOUT_MS;
      const maxChars = Math.min(p.promptBudgetChars ?? Infinity, compact ? COMPACT_CHARS : Infinity);
      return fn(p, { timeoutMs, maxAttempts: 2, retryTransient: false, signal }, maxChars);
    },
    { budgetMs, maxParallel: 4, hedgeMs: ideas ? 15_000 : 12_000, enough: ideas ? 2 : 1, graceMs: ideas ? 30_000 : 8_000, settleMs: ideas ? 50_000 : 8_000 },
  );
  if (res.ok) return { ok: true, answers: res.answers.map((a) => ({ value: a.value, used: a.entry.key })), note: res.notes.length ? `(${res.notes.join("; ")})` : undefined };
  return { ok: false, note: `AI providers unavailable (${res.notes.join("; ") || "none answered"}); the rule-based analyst was used instead.` };
}

/** Runs a stage once: idempotent (a succeeded/skipped stage is not re-run), status + timing recorded. */
async function withStage(assessmentId: string, stage: Stage, fn: (db: Db) => Promise<{ message?: string; stats?: Record<string, unknown> }>) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(stageRuns)
    .where(and(eq(stageRuns.assessmentId, assessmentId), eq(stageRuns.stage, stage)));
  if (row && (row.status === "succeeded" || row.status === "skipped")) return row.status;
  await db
    .update(stageRuns)
    .set({
      status: "running",
      startedAt: new Date(),
      attempt: (row?.attempt ?? 0) + 1,
      message: null,
    })
    .where(and(eq(stageRuns.assessmentId, assessmentId), eq(stageRuns.stage, stage)));
  try {
    const res = await fn(db);
    await db
      .update(stageRuns)
      .set({
        status: "succeeded",
        finishedAt: new Date(),
        message: res.message ?? null,
        stats: res.stats ?? {},
      })
      .where(and(eq(stageRuns.assessmentId, assessmentId), eq(stageRuns.stage, stage)));
    return "succeeded";
  } catch (err) {
    const skipped = err instanceof StageSkip || err instanceof PolicyBlockedError;
    await db
      .update(stageRuns)
      .set({
        status: skipped ? "skipped" : "failed",
        finishedAt: new Date(),
        message: (err as Error).message.slice(0, 1000),
      })
      .where(and(eq(stageRuns.assessmentId, assessmentId), eq(stageRuns.stage, stage)));
    if (skipped) return "skipped";
    throw err;
  }
}

async function loadAssessment(db: Db, id: string) {
  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) throw new Error(`Assessment ${id} not found`);
  return a;
}

function llmLogger(db: Db, assessmentId: string, stage: string) {
  return async (l: CallLog) => {
    await db.insert(llmCalls).values({ assessmentId, stage, ...l });
  };
}

// ---------------------------------------------------------------------------------------------
// Stage A - Discovery: crawl + extract + evidence (incl. raw detection signals)
// ---------------------------------------------------------------------------------------------
export async function runDiscover(assessmentId: string) {
  return withStage(assessmentId, "discover", async (db) => {
    const e = env();
    const a = await loadAssessment(db, assessmentId);
    await db
      .update(assessments)
      .set({ status: "running", startedAt: a.startedAt ?? new Date() })
      .where(eq(assessments.id, assessmentId));

    let [site] = await db
      .select()
      .from(sources)
      .where(and(eq(sources.assessmentId, assessmentId), eq(sources.kind, "website")));
    if (!site)
      [site] = await db
        .insert(sources)
        .values({
          assessmentId,
          kind: "website",
          label: a.host,
          confidential: false,
        })
        .returning();

    if (a.context?.trim()) {
      await storeEvidence(
        db,
        assessmentId,
        site.id,
        [
          {
            kind: "user_context",
            location: "Context provided by the assessor",
            excerpt: a.context.trim().slice(0, 1000),
          },
        ],
        false,
      );
    }
    if (a.businessType || a.objective) {
      const said = [
        a.businessType && `business type: ${a.businessType}`,
        a.objective && `main objective: ${OBJECTIVES[a.objective as ObjectiveId]?.label ?? a.objective}`,
      ]
        .filter(Boolean)
        .join("; ");
      await storeEvidence(
        db,
        assessmentId,
        site.id,
        [
          {
            kind: "user_context",
            location: "Provided by the visitor on the scan form",
            excerpt: `Visitor says - ${said}.`,
          },
        ],
        false,
      );
    }

    const already = await db.select({ url: pages.finalUrl }).from(pages).where(eq(pages.assessmentId, assessmentId));
    const report = await crawlSite(new URL(a.targetUrl), {
      maxPages: a.config.maxPages,
      concurrency: e.CRAWL_CONCURRENCY,
      deadlineMs: 200_000,
      skipUrls: new Set(already.map((r) => r.url)),
      fetch: {
        maxBytes: e.CRAWL_MAX_BYTES,
        timeoutMs: e.CRAWL_TIMEOUT_MS,
        userAgent: e.CRAWL_USER_AGENT,
      },
      // Only used for pages whose server HTML is an empty JS shell, and only where Chromium is available.
      renderer: (u) =>
        renderPage(u, {
          maxBytes: e.CRAWL_MAX_BYTES,
          timeoutMs: e.CRAWL_TIMEOUT_MS,
          userAgent: e.CRAWL_USER_AGENT,
        }),
    });

    if (report.pages.length === 0 && already.length === 0) {
      // These sentences are matched in friendlyError (scan page), which says them in plain words.
      if (report.blocked) throw new Error(`The website refused our scanner (HTTP ${report.blocked.status}).`);
      if (report.broken.length) throw new Error(`The website answered with an error page (HTTP ${report.broken[0].status}).`);
      throw new Error(`Could not fetch the website: ${report.errors[0]?.error ?? "no pages returned"}`);
    }

    let evidenceCount = 0;
    for (const p of report.pages) {
      const x = p.extracted;
      const [row] = await db
        .insert(pages)
        .values({
          assessmentId,
          sourceId: site.id,
          url: p.url,
          finalUrl: p.response.finalUrl,
          httpStatus: p.response.status,
          contentType: p.response.contentType || "unknown",
          bytes: p.response.bytes,
          truncated: p.response.truncated,
          title: x?.title ?? null,
          pageType: p.pageType,
          contentHash: createHash("sha256")
            .update(x?.mainText ?? "")
            .digest("hex")
            .slice(0, 32),
          extracted: x
            ? {
                headings: x.headings,
                forms: x.forms,
                jsonLd: x.jsonLd,
                navLabels: x.navLabels,
                signals: x.signals,
                generator: x.generator,
                lang: x.lang,
                externalHosts: x.externalHosts.slice(0, 40),
                scriptCount: x.scriptSrcs.length,
                internalLinkCount: x.internalLinks.length,
                redirects: p.response.redirects,
                rendered: Boolean(p.rendered),
              }
            : { redirects: p.response.redirects },
          text: x?.mainText ?? "",
          fetchedAt: new Date(p.response.fetchedAt),
        })
        .onConflictDoNothing()
        .returning({ id: pages.id });
      if (!row) continue; // duplicate final URL (already stored)
      const drafts = pageEvidence(p).map((d) => ({ ...d, pageId: row.id }));
      evidenceCount += drafts.length;
      await storeEvidence(db, assessmentId, site.id, drafts, false);
    }
    await storeEvidence(db, assessmentId, site.id, siteEvidence(report), false);

    await db
      .update(sources)
      .set({
        metadata: {
          robots: report.robots,
          sitemap: report.sitemap,
          skipped: report.skipped.slice(0, 50),
          errors: report.errors.slice(0, 50),
          broken: report.broken.slice(0, 50),
          finalHomeUrl: report.finalHomeUrl,
        },
      })
      .where(eq(sources.id, site.id));

    return {
      message: `Analysed ${report.pages.length} page(s)${report.errors.length ? `, ${report.errors.length} could not be fetched` : ""}.`,
      stats: {
        pages: report.pages.length + already.length,
        evidence: evidenceCount,
        errors: report.errors.length,
        skipped: report.skipped.length,
        robotsFound: report.robots.found,
        sitemapUrls: report.sitemap.urlCount,
      },
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Stage C - Technology & capability assessment (deterministic)
// ---------------------------------------------------------------------------------------------
export async function runDetect(assessmentId: string) {
  return withStage(assessmentId, "detect", async (db) => {
    const sigRows = await db
      .select({
        id: evidence.id,
        signal: evidence.signal,
        location: evidence.location,
        excerpt: evidence.excerpt,
      })
      .from(evidence)
      .where(and(eq(evidence.assessmentId, assessmentId), isNotNull(evidence.signal)));
    const signals: SignalWithEvidence[] = sigRows.map((r) => ({
      ruleId: r.signal!.ruleId,
      patternKey: r.signal!.patternKey,
      patternType: r.signal!.patternType,
      strength: r.signal!.strength as SignalWithEvidence["strength"],
      location: r.location,
      excerpt: r.excerpt,
      evidenceId: r.id,
      externalHost: r.signal!.externalHost,
    }));
    const pageRows = await db
      .select({
        id: pages.id,
        finalUrl: pages.finalUrl,
        pageType: pages.pageType,
        extracted: pages.extracted,
      })
      .from(pages)
      .where(eq(pages.assessmentId, assessmentId));
    const home = pageRows.find((p) => p.pageType === "home")?.finalUrl;
    const tech = aggregateSignals(signals, home ? { home, pages: pageRows.map((p) => p.finalUrl) } : undefined);

    await db.delete(findings).where(and(eq(findings.assessmentId, assessmentId), inArray(findings.type, ["technology", "capability"])));
    for (const t of tech) {
      const [f] = await db
        .insert(findings)
        .values({
          assessmentId,
          type: "technology",
          key: t.ruleId,
          label: t.name,
          category: t.category,
          certainty: t.certainty,
          confidence: t.confidence,
          method: t.method,
          detail: {
            reasons: t.reasons,
            integration: t.integration ?? null,
            categoryLabel: CATEGORY_LABELS[t.category],
            externalHosts: t.externalHosts ?? null,
          },
          limitations: t.limitations,
        })
        .returning({ id: findings.id });
      if (t.evidenceIds.length)
        await db
          .insert(findingEvidence)
          .values(t.evidenceIds.slice(0, 20).map((evidenceId) => ({ findingId: f.id, evidenceId })))
          .onConflictDoNothing();
    }

    const evRows = await db
      .select({
        id: evidence.id,
        ref: evidence.ref,
        pageId: evidence.pageId,
        kind: evidence.kind,
        location: evidence.location,
        excerpt: evidence.excerpt,
      })
      .from(evidence)
      .where(eq(evidence.assessmentId, assessmentId));
    const caps = deriveCapabilities(
      pageRows,
      evRows,
      tech.map((t) => ({
        key: t.ruleId,
        category: t.category,
        certainty: t.certainty,
      })),
    );
    for (const c of caps) {
      const [f] = await db
        .insert(findings)
        .values({
          assessmentId,
          type: "capability",
          key: c.key,
          label: c.label,
          category: c.category,
          certainty: c.certainty,
          confidence: c.confidence,
          method: c.method,
          detail: c.detail,
          limitations: c.limitations ?? null,
        })
        .returning({ id: findings.id });
      if (c.evidenceIds.length)
        await db
          .insert(findingEvidence)
          .values(
            c.evidenceIds.map((evidenceId) => ({
              findingId: f.id,
              evidenceId,
            })),
          )
          .onConflictDoNothing();
    }
    // The score needs only what is known now. Saving it here lets the visitor see it while the AI ideas are prepared.
    await saveReadiness(db, assessmentId);
    return {
      message: `${tech.filter((t) => t.certainty === "confirmed").length} confirmed technologies, ${caps.length} observed capabilities.`,
      stats: {
        technologies: tech.length,
        confirmed: tech.filter((t) => t.certainty === "confirmed").length,
        capabilities: caps.length,
        signals: signals.length,
      },
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Evidence pack for the model: key pages first, size-capped, wrapped as untrusted data.
// ---------------------------------------------------------------------------------------------
const PAGE_PRIORITY: Record<string, number> = {
  home: 0,
  about: 1,
  services: 2,
  products: 3,
  pricing: 4,
  support: 5,
  docs: 6,
  contact: 7,
  booking: 8,
  case_studies: 9,
  product_detail: 10,
  blog_index: 11,
  other: 12,
  blog_post: 13,
  careers: 14,
  account: 15,
  legal: 16,
};
const PACK_KINDS = new Set(["text_excerpt", "form", "structured_data", "link", "user_context", "document_excerpt"]);

async function buildEvidencePack(db: Db, assessmentId: string, maxChars = 60_000) {
  const rows = await db
    .select({
      ref: evidence.ref,
      kind: evidence.kind,
      location: evidence.location,
      excerpt: evidence.excerpt,
      confidential: evidence.confidential,
      pageType: pages.pageType,
      pageId: evidence.pageId,
    })
    .from(evidence)
    .leftJoin(pages, eq(evidence.pageId, pages.id))
    .where(eq(evidence.assessmentId, assessmentId));
  const eligible = rows
    .filter((r) => PACK_KINDS.has(r.kind))
    .sort((a, b) => {
      const pa = a.kind === "user_context" || a.kind === "document_excerpt" ? -1 : (PAGE_PRIORITY[a.pageType ?? "other"] ?? 12);
      const pb = b.kind === "user_context" || b.kind === "document_excerpt" ? -1 : (PAGE_PRIORITY[b.pageType ?? "other"] ?? 12);
      return pa - pb || Number(a.ref.slice(1)) - Number(b.ref.slice(1));
    });
  const toLine = (r: (typeof eligible)[number]) => `[${r.ref}] (${r.kind}; ${r.location}) ${escapeEvidence(r.excerpt)}`;
  const chosen = new Set(pickWithinBudget(eligible.map((r) => ({ item: r, group: r.pageId ?? r.kind, size: toLine(r).length })), maxChars));
  const kept = eligible.filter((r) => chosen.has(r)); // keeps the page order
  const lines = kept.map(toLine);
  const included = new Map(kept.map((r) => [r.ref, r.excerpt]));
  const confidential = kept.some((r) => r.confidential);
  return {
    text: `<evidence>\n${lines.join("\n")}\n</evidence>`,
    included,
    confidential,
    total: eligible.length,
  };
}

async function verifiedFindingsText(db: Db, assessmentId: string) {
  const rows = await db
    .select()
    .from(findings)
    .where(and(eq(findings.assessmentId, assessmentId), inArray(findings.type, ["technology", "capability"])));
  const fe = rows.length
    ? await db
        .select({ findingId: findingEvidence.findingId, ref: evidence.ref })
        .from(findingEvidence)
        .innerJoin(evidence, eq(findingEvidence.evidenceId, evidence.id))
        .where(
          inArray(
            findingEvidence.findingId,
            rows.map((r) => r.id),
          ),
        )
    : [];
  const refsBy = new Map<string, string[]>();
  fe.forEach((x) => refsBy.set(x.findingId, [...(refsBy.get(x.findingId) ?? []), x.ref]));
  const lines = rows
    .filter((r) => r.certainty !== "possible")
    .map((r) => {
      const integ = (r.detail as { integration?: string | null }).integration;
      return `- [${r.type}] ${r.label} (${r.category}; ${r.certainty}; refs ${(refsBy.get(r.id) ?? []).slice(0, 4).join(", ") || "none"})${integ ? ` - known integration surface: ${integ}` : ""}`;
    });
  const refs = new Map<string, string>();
  // A limitation (such as "text built by JavaScript") is something we could not see, never a reason for an idea.
  const reasons = new Map(rows.filter((r) => r.category !== "limitation").map((r) => [r.id, r.label]));
  fe.forEach((x) => reasons.has(x.findingId) && refs.set(x.ref, reasons.get(x.findingId)!));
  const chat = existingChat(rows.filter((r) => r.type === "technology").map((r) => ({ key: r.key, label: r.label, category: r.category, certainty: r.certainty, refs: refsBy.get(r.id) ?? [] })));
  return {
    text: lines.join("\n") || "- No technologies or capabilities could be verified.",
    rows,
    refs,
    chat,
  };
}

// ---------------------------------------------------------------------------------------------
// Stage B - Business understanding (LLM, citation-verified)
// ---------------------------------------------------------------------------------------------
export async function runBusiness(assessmentId: string) {
  return withStage(assessmentId, "business", async (db) => {
    // Keyword rules cannot tell a project tool with building examples from a builder, so AI reads the business; the rules are the fallback.
    const tech = await verifiedFindingsText(db, assessmentId);
    const ai = await withAiChain(db, assessmentId, "business", async (provider, call, maxChars) => {
      const pack = await buildEvidencePack(db, assessmentId, Math.min(60_000, maxChars));
      const { data } = await callStructured(
        provider,
        {
          promptId: "business",
          promptVersion: PROMPT_VERSIONS.business,
          system: businessSystemPrompt(),
          user: `Verified technology and capability findings (deterministic):\n${tech.text}\n\nEvidence from the website${pack.confidential ? " and client documents" : ""}:\n${pack.text}\n\nProduce the business profile.`,
          schema: BusinessProfileSchema,
        },
        { containsConfidential: pack.confidential, ...call, log: llmLogger(db, assessmentId, "business") },
      );
      return { data, pack };
    });
    if (!ai.ok) return localBusiness(db, assessmentId, ai.note);
    const { value, used } = ai.answers[0];
    const { data, pack } = value;
    {
      const ev = pack.included;
      const stats = emptyStats();
      const g = groundBusiness(data, ev, stats);
      await db.delete(businessProfiles).where(eq(businessProfiles.assessmentId, assessmentId));
      await db.insert(businessProfiles).values({
        assessmentId,
        sufficiency: data.sufficiency,
        data: g as unknown as Record<string, unknown>,
        grounding: { ...stats, unsupportedRate: unsupportedRate(stats) },
      });
      await db.delete(questions).where(and(eq(questions.assessmentId, assessmentId), eq(questions.stage, "business")));
      if (data.informationGaps.length)
        await db.insert(questions).values(
          data.informationGaps.map((q) => ({
            assessmentId,
            stage: "business",
            question: q.question,
            why: q.whyItMatters,
          })),
        );
      return {
        message: `Business understanding (${used}): ${data.sufficiency}. ${stats.droppedUncited} uncited claim(s) removed. ${ai.note ?? ""}`.trim(),
        stats: { ...stats, packItems: ev.size, packTotal: pack.total, provider: used },
      };
    }
  });
}

/** Business understanding by the local analyst: every statement is built from, and cited to, website evidence. */
async function localBusiness(db: Db, assessmentId: string, note?: string) {
  // Default path: the local analyst (no AI API). Every statement is built from - and cited to - website evidence.
  const input = await loadLocalInput(db, assessmentId);
  const { citer, profile } = runLocalAnalysis(input);
  await persistPassages(db, assessmentId, citer.added);
  const ev = new Map<string, string>([
    ...input.evidence.filter((e) => !e.confidential).map((e) => [e.ref, e.excerpt] as [string, string]),
    ...citer.added.map((a) => [a.ref, a.excerpt] as [string, string]),
  ]);
  const stats = emptyStats();
  const g = groundBusiness(profile, ev, stats);
  // Analyst citations are chosen because the evidence contains the cue phrase, so lexical "weak" flags do not apply.
  stripWeak(g);
  stats.weak = 0;
  await db.delete(businessProfiles).where(eq(businessProfiles.assessmentId, assessmentId));
  await db.insert(businessProfiles).values({
    assessmentId,
    sufficiency: profile.sufficiency,
    data: g as unknown as Record<string, unknown>,
    grounding: {
      ...stats,
      unsupportedRate: unsupportedRate(stats),
      method: LOCAL_ANALYST_VERSION,
    },
  });
  await db.delete(questions).where(and(eq(questions.assessmentId, assessmentId), eq(questions.stage, "business")));
  if (profile.informationGaps.length)
    await db.insert(questions).values(
      profile.informationGaps.map((q) => ({
        assessmentId,
        stage: "business",
        question: q.question,
        why: q.whyItMatters,
      })),
    );
  return {
    message: `${note ? `${note} ` : ""}Business understanding (${LOCAL_ANALYST_VERSION}, no AI API): ${profile.sufficiency}. ${stats.kept} cited statements.`,
    stats: {
      ...stats,
      method: LOCAL_ANALYST_VERSION,
      passagesAdded: citer.added.length,
    },
  };
}

function stripWeak(g: Record<string, unknown>) {
  for (const v of Object.values(g)) {
    if (Array.isArray(v)) v.forEach((x) => x && typeof x === "object" && delete (x as { weak?: boolean }).weak);
    else if (v && typeof v === "object") delete (v as { weak?: boolean }).weak;
  }
}

/** Applies citation verification to every claim in the business profile. */
export function groundBusiness(p: BusinessProfile, ev: Map<string, string>, stats: GroundingStats) {
  const one = <T extends { evidence: string[] }>(item: T, text: string) => {
    const g = groundClaim(item, text, item.evidence, ev, stats);
    return g ? { ...item, evidence: g.validRefs, support: g.support, weak: g.weak } : null;
  };
  const many = <T extends { evidence: string[] }>(items: T[], text: (t: T) => string) => items.map((i) => one(i, text(i))).filter(Boolean);
  return {
    businessName: p.businessName,
    summary: one(p.summary, p.summary.text),
    industry: one(p.industry, p.industry.value),
    businessModel: one(p.businessModel, `${p.businessModel.value.replace(/_/g, " ")} ${p.businessModel.explanation}`),
    offerings: many(p.offerings, (o) => `${o.name} ${o.description}`),
    customerSegments: many(p.customerSegments, (c) => c.text),
    userJourneys: many(p.userJourneys, (j) => `${j.name} ${j.steps.join(" ")}`),
    operationalSignals: many(p.operationalSignals, (o) => o.observation),
    informationGaps: p.informationGaps,
    sufficiency: p.sufficiency,
  };
}

// ---------------------------------------------------------------------------------------------
// Stage D - AI opportunity discovery (LLM, catalogue-bounded, citation-verified)
// ---------------------------------------------------------------------------------------------
export async function runOpportunities(assessmentId: string) {
  return withStage(assessmentId, "opportunities", async (db) => {
    const [profile] = await db.select().from(businessProfiles).where(eq(businessProfiles.assessmentId, assessmentId));
    if (!profile) throw new StageSkip("Business understanding is not available, so opportunities were not generated (we do not recommend without context).");
    if (profile.sufficiency === "insufficient")
      throw new StageSkip("The public evidence was not enough to understand the business. Answer the open questions and re-run.");
    const verified = await verifiedFindingsText(db, assessmentId);
    const catalogueText = CATALOGUE.map((c) => `  - ${c.id}: ${c.name} - ${c.description} Good fit: ${c.goodFitWhen} Poor fit: ${c.poorFitWhen}`).join("\n");
    // The only AI step by default: recommend features from the verified signals. Smaller prompts for tight free tiers.
    const ai = await withAiChain(db, assessmentId, "opportunities", async (provider, call, maxChars) => {
      const budget = Math.min(45_000, maxChars);
      const pack = await buildEvidencePack(db, assessmentId, budget);
      const { data } = await callStructured(
        provider,
        {
          promptId: "opportunities",
          promptVersion: PROMPT_VERSIONS.opportunities,
          system: opportunitiesSystemPrompt(catalogueText),
          user: `Verified business profile (claims already citation-checked):\n${JSON.stringify(profile.data).slice(0, Math.round(budget / 3.5))}\n\nVerified technology and capability findings:\n${verified.text.slice(0, Math.round(budget / 2))}\n\nEvidence:\n${pack.text}\n\nIdentify the AI integration opportunities.`,
          schema: OpportunitiesSchema,
        },
        { containsConfidential: pack.confidential, ...call, log: llmLogger(db, assessmentId, "opportunities") },
      );
      // Evidence the model may cite: the pack plus refs attached to verified findings.
      const citable = new Map(pack.included);
      verified.refs.forEach((label, ref) => citable.set(ref, citable.get(ref) ?? label));
      const stats = emptyStats();
      const ideas = data.opportunities.flatMap((op) => {
        const g = groundClaim(op, `${op.businessProblem} ${op.currentProcess} ${op.expectedBenefit}`, op.evidence, citable, stats);
        if (!g) return [];
        const idea = buildOnExisting(plainIdea(op), g.validRefs, verified.chat);
        return [{ op: idea.op, validRefs: idea.refs, support: g.support, weak: g.weak }];
      });
      // No usable idea is not an answer, unless the model says why AI does not fit: let another model try.
      if (!ideas.length && data.aiIntegrationAdvisable) throw new InvalidModelOutputError(data.opportunities.length ? "none of the ideas cited real evidence" : "no ideas were returned");
      return { by: `${provider.id}:${provider.model}`, ideas, output: data, stats };
    });
    if (!ai.ok) return localOpportunities(db, assessmentId, profile.sufficiency, ai.note);
    {
      const checked = ai.answers.map((a) => a.value);
      // One strong answer is used as it is; two lighter ones are combined in code.
      const { picked, notRecommended: rejected } = checked.length > 1 ? mergeIdeas(checked) : { picked: checked[0].ideas.map((i) => ({ ...i, by: checked[0].by })), notRecommended: checked[0].output.notRecommended };
      const used = [...new Set(picked.length ? picked.map((p) => p.by) : checked.map((c) => c.by))].join(" + ");
      const data = (checked.find((c) => c.by === picked[0]?.by) ?? checked[0]).output;
      const proposed = checked.reduce((n, c) => n + c.output.opportunities.length, 0);
      const stats = checked.reduce((sum, c) => ({ claims: sum.claims + c.stats.claims, kept: sum.kept + c.stats.kept, droppedUncited: sum.droppedUncited + c.stats.droppedUncited, invalidRefs: sum.invalidRefs + c.stats.invalidRefs, weak: sum.weak + c.stats.weak }), emptyStats());
      await db.delete(opportunities).where(eq(opportunities.assessmentId, assessmentId));
      for (const i of picked)
        await db.insert(opportunities).values({
          assessmentId,
          categoryId: i.op.categoryId,
          title: i.op.title,
          data: { ...i.op, evidence: i.validRefs } as unknown as Record<string, unknown>,
          evidenceRefs: i.validRefs,
          grounding: { support: i.support, weak: i.weak, method: `ai:${i.by}` },
        });
      const kept = picked.length;
      // Plan §5: AI ideas not tied to evidence are dropped. If none survive, use the rule-based analyst instead of showing nothing.
      if (kept === 0) {
        return localOpportunities(
          db,
          assessmentId,
          profile.sufficiency,
          proposed
            ? `All ${proposed} AI idea(s) failed evidence verification and were dropped; the rule-based analyst was used instead.`
            : `${used} proposed no opportunities; the rule-based analyst was used instead.`,
        );
      }
      // Plan §2: 3–4 feature cards. Fewer verified AI ideas → add rule-based ideas for other categories (labelled as such).
      let added = "";
      let notRecommended = rejected;
      if (kept < 3) {
        const exclude = new Set(checked.flatMap((c) => c.output.opportunities.map((o) => o.categoryId)));
        const top = await localOpportunities(db, assessmentId, profile.sufficiency, undefined, { exclude, max: 4 - kept });
        added = ` Added ${top.stats.kept} rule-based idea(s) for other categories to reach the 3–4 cards.`;
        // A category the rule-based analyst found evidence for is no longer listed as "not recommended".
        notRecommended = notRecommended.filter((n) => !top.stats.addedCategories.includes(n.categoryId));
      }
      return {
        message: `${kept} evidence-backed opportunit${kept === 1 ? "y" : "ies"} from ${used}; ${stats.droppedUncited} dropped for missing evidence.${added} ${ai.note ?? ""}`.trim(),
        stats: {
          ...stats,
          provider: used,
          proposed,
          kept,
          notRecommended,
          aiIntegrationAdvisable: data.aiIntegrationAdvisable,
          overallRationale: data.overallRationale,
        },
      };
    }
  });
}

/** Catalogue-bounded opportunities from the local analyst, grounded with the same checks as AI output. */
/**
 * Catalogue-bounded opportunities from the local analyst. With `topUp`, existing (AI) opportunities are kept and only
 * categories they don't cover are added, up to `topUp.max` - so the report reaches the plan's 3–4 feature cards.
 */
async function localOpportunities(db: Db, assessmentId: string, sufficiency: string, note?: string, topUp?: { exclude: Set<string>; max: number }) {
  const input = await loadLocalInput(db, assessmentId);
  const { citer, facts } = runLocalAnalysis(input);
  const data = discoverOpportunities(input, facts, citer, sufficiency as Parameters<typeof discoverOpportunities>[3]);
  await persistPassages(db, assessmentId, citer.added);
  const citable = new Map<string, string>([
    ...input.evidence.filter((e) => !e.confidential).map((e) => [e.ref, e.excerpt] as [string, string]),
    ...citer.added.map((a) => [a.ref, a.excerpt] as [string, string]),
  ]);
  const chat = existingChat(input.technologies);
  const stats = emptyStats();
  if (!topUp) await db.delete(opportunities).where(eq(opportunities.assessmentId, assessmentId));
  let kept = 0;
  const addedCategories: string[] = [];
  for (const op of data.opportunities) {
    if (topUp && (topUp.exclude.has(op.categoryId) || kept >= topUp.max)) continue;
    const g = groundClaim(op, `${op.businessProblem} ${op.currentProcess}`, op.evidence, citable, stats);
    if (!g) continue;
    kept++;
    addedCategories.push(op.categoryId);
    const idea = buildOnExisting(op, g.validRefs, chat);
    await db.insert(opportunities).values({
      assessmentId,
      categoryId: op.categoryId,
      title: op.title,
      data: { ...idea.op, evidence: idea.refs } as unknown as Record<string, unknown>,
      evidenceRefs: idea.refs,
      grounding: {
        support: g.support,
        weak: false,
        method: LOCAL_ANALYST_VERSION,
      },
    });
  }
  return {
    message: `${note ? `${note} ` : ""}${kept} evidence-backed opportunit${kept === 1 ? "y" : "ies"} (${LOCAL_ANALYST_VERSION}, no AI API); ${data.notRecommended.length} categor${data.notRecommended.length === 1 ? "y" : "ies"} rejected with reasons.`,
    stats: {
      ...stats,
      weak: 0,
      proposed: data.opportunities.length,
      kept,
      notRecommended: data.notRecommended,
      aiIntegrationAdvisable: data.aiIntegrationAdvisable,
      overallRationale: data.overallRationale,
      method: LOCAL_ANALYST_VERSION,
      addedCategories,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Stage E - Scoring & feasibility (deterministic rubric)
// ---------------------------------------------------------------------------------------------
export async function runScore(assessmentId: string) {
  return withStage(assessmentId, "score", async (db) => {
    // Integration Readiness Score first: it depends only on detected signals, so it exists even when no
    // opportunity was proposed.
    const readiness = await saveReadiness(db, assessmentId);
    const scoreNote = readiness ? `Integration Readiness Score ${readiness.score}/100 (${READINESS_VERSION}).` : "No readiness score: the pages had almost no readable text.";
    const ops = await db.select().from(opportunities).where(eq(opportunities.assessmentId, assessmentId));
    if (!ops.length)
      return {
        message: `${scoreNote} No opportunities to score.`,
        stats: { readiness: readiness?.score ?? null },
      };
    const tech = await db.select().from(findings).where(eq(findings.assessmentId, assessmentId));
    const pageRows = await db.select({ pageType: pages.pageType, extracted: pages.extracted }).from(pages).where(eq(pages.assessmentId, assessmentId));
    const hasKnownIntegrationSurface = tech.some(
      (t) =>
        t.type === "technology" &&
        (t.certainty === "confirmed" || t.certainty === "inferred") &&
        Boolean(RULES_BY_ID.get(t.key)?.integration) &&
        ["cms", "ecommerce", "framework", "headless_cms", "marketing_automation", "crm", "live_chat", "backend_service"].includes(t.category),
    );
    const contentPages = pageRows.filter((p) => !["legal", "account", "careers"].includes(p.pageType)).length;
    const hasSupportContent = pageRows.some((p) => p.pageType === "support" || p.pageType === "docs");
    const clientRenderedShell =
      pageRows.filter((p) => (p.extracted?.signals as { clientRenderedShell?: boolean } | undefined)?.clientRenderedShell).length > pageRows.length / 2;

    const scored = ops.map((o) => {
      const draft = o.data as unknown as OpportunityDraft;
      const s = scoreOpportunity(draft, {
        hasKnownIntegrationSurface,
        clientRenderedShell,
        validEvidenceCount: o.evidenceRefs.length,
        weaklyGrounded: Boolean((o.grounding as { weak?: boolean }).weak),
        contentPages,
        hasSupportContent,
      });
      return { id: o.id, title: o.title, ...s };
    });
    const ranked = rankOpportunities(scored);
    for (const [i, s] of ranked.entries()) {
      await db
        .update(opportunities)
        .set({
          scores: s.criteria as unknown as Record<string, unknown>,
          priorityScore: s.priorityScore,
          feasibility: s.feasibility,
          feasibilityReasons: s.feasibilityReasons,
          rank: i + 1,
        })
        .where(eq(opportunities.id, s.id));
    }
    return {
      message: `${scoreNote} Scored ${ranked.length} opportunities with ${RUBRIC_VERSION}.`,
      stats: {
        readiness: readiness?.score ?? null,
        hasKnownIntegrationSurface,
        contentPages,
        hasSupportContent,
        clientRenderedShell,
      },
    };
  });
}

async function saveReadiness(db: Db, assessmentId: string): Promise<Readiness | null> {
  const readiness = await computeAssessmentReadiness(db, assessmentId);
  await db
    .update(assessments)
    .set({ readinessScore: readiness?.score ?? null, readiness: readiness as unknown as Record<string, unknown> | null })
    .where(eq(assessments.id, assessmentId));
  return readiness;
}

/**
 * Gathers detected signals from the database and applies the readiness rules (src/lib/scoring/readiness.ts).
 * Null when the pages had almost no readable text: then there is nothing to base a score on.
 */
export async function computeAssessmentReadiness(db: Db, assessmentId: string): Promise<Readiness | null> {
  const input = await loadLocalInput(db, assessmentId);
  const pageRows = await db
    .select({
      pageType: pages.pageType,
      extracted: pages.extracted,
      text: pages.text,
    })
    .from(pages)
    .where(eq(pages.assessmentId, assessmentId));
  const textChars = pageRows.reduce((n, p) => n + p.text.trim().length, 0);
  if (!enoughToScore(textChars)) return null;
  const [site] = await db
    .select({ metadata: sources.metadata })
    .from(sources)
    .where(and(eq(sources.assessmentId, assessmentId), eq(sources.kind, "website")));
  const sitemapMeta = (site?.metadata as { sitemap?: { found: boolean; urlCount: number; complete?: boolean } } | undefined)?.sitemap ?? { found: false, urlCount: 0, complete: false };
  const sitemapRef = input.evidence.find((e) => e.kind === "sitemap")?.ref;
  return computeReadiness({
    technologies: input.technologies.map((t) => ({
      key: t.key,
      label: t.label,
      category: t.category,
      certainty: t.certainty,
      refs: t.refs,
      integration: t.integration ?? undefined,
    })),
    capabilities: input.capabilities.map((c) => ({
      key: c.key,
      label: c.label,
      certainty: c.certainty,
      refs: c.refs,
    })),
    pages: pageRows.map((p) => ({
      pageType: p.pageType,
      clientRenderedShell: Boolean((p.extracted?.signals as { clientRenderedShell?: boolean } | undefined)?.clientRenderedShell),
    })),
    sitemap: { ...sitemapMeta, ref: sitemapRef },
    textChars,
  });
}

// ---------------------------------------------------------------------------------------------
// Stage F - Report narrative (LLM writes prose ONLY from verified data; numbers are checked)
// ---------------------------------------------------------------------------------------------
export async function runReport(assessmentId: string) {
  return withStage(assessmentId, "report", async (db) => {
    const facts = await reportFacts(db, assessmentId);
    let narrative: Narrative & {
      source: "model" | "deterministic";
      rejectedReason?: string;
    } = { ...deterministicNarrative(facts), source: "deterministic" };
    // Report wording is code by default (deterministic, numbers always correct). AI only if AI_STAGES includes "narrative".
    if (facts.opportunities.length) {
      const ai = await withAiChain(db, assessmentId, "narrative", async (provider, call) => {
        const { data } = await callStructured(
          provider,
          { promptId: "narrative", promptVersion: PROMPT_VERSIONS.narrative, system: narrativeSystemPrompt(), user: `Assessment facts (JSON):\n${JSON.stringify(facts)}`, schema: NarrativeSchema, maxOutputTokens: 4000 },
          { containsConfidential: false, ...call, log: llmLogger(db, assessmentId, "report") },
        );
        return data;
      });
      if (ai.ok) {
        const data = ai.answers[0].value;
        const bad = unknownNumbers(`${data.executiveSummary} ${data.keyMessage} ${data.nextSteps.join(" ")}`, JSON.stringify(facts));
        narrative = bad.length ? { ...narrative, rejectedReason: `Model narrative mentioned numbers not in the data (${bad.slice(0, 5).join(", ")}).` } : { ...data, source: "model" };
      } else if (ai.note) {
        narrative = { ...narrative, rejectedReason: ai.note };
      }
    }
    const chain = getProviderChain("opportunities").map((c) => c.key);
    const versions = {
      rules: RULESET_VERSION,
      catalogue: CATALOGUE_VERSION,
      rubric: RUBRIC_VERSION,
      readiness: READINESS_VERSION,
      analyst: LOCAL_ANALYST_VERSION,
      aiStages: env().AI_STAGES,
      ...(chain.length ? { ...PROMPT_VERSIONS, provider: chain.join(" → ") } : { provider: "none (rule-based analyst)" }),
    };
    await db.insert(reports).values({
      assessmentId,
      narrative: narrative as unknown as Record<string, unknown>,
      versions,
    });
    await db.update(assessments).set({ versions }).where(eq(assessments.id, assessmentId));
    return { message: `Report generated (${narrative.source} summary).` };
  });
}

async function reportFacts(db: Db, assessmentId: string) {
  const a = await loadAssessment(db, assessmentId);
  const [profile] = await db.select().from(businessProfiles).where(eq(businessProfiles.assessmentId, assessmentId));
  const f = await db.select().from(findings).where(eq(findings.assessmentId, assessmentId));
  const ops = await db.select().from(opportunities).where(eq(opportunities.assessmentId, assessmentId));
  const q = await db.select().from(questions).where(eq(questions.assessmentId, assessmentId));
  const pageCount = (await db.select({ id: pages.id }).from(pages).where(eq(pages.assessmentId, assessmentId))).length;
  const p = profile?.data as
    | {
        businessName?: string;
        summary?: { text: string } | null;
        sufficiency?: string;
      }
    | undefined;
  return {
    site: a.host,
    businessName: p?.businessName ?? null,
    businessSummary: p?.summary?.text ?? null,
    businessUnderstanding: (profile?.sufficiency ?? "not_available") as "sufficient" | "partial" | "insufficient" | "not_available",
    pagesAnalysed: pageCount,
    confirmedTechnologies: f.filter((x) => x.type === "technology" && x.certainty === "confirmed").map((x) => x.label),
    capabilities: f.filter((x) => x.type === "capability").map((x) => x.label),
    opportunities: ops
      .sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99))
      .map((o) => ({
        rank: o.rank,
        title: o.title,
        feasibility: o.feasibility,
        priorityScore: o.priorityScore,
        benefit: (o.data as { expectedBenefit?: string }).expectedBenefit,
      })),
    openQuestions: q.map((x) => x.question).slice(0, 6),
  };
}

type Facts = Awaited<ReturnType<typeof reportFacts>>;

const FEAS_LABEL: Record<string, string> = {
  ready: "ready to start now",
  with_prerequisites: "possible once a few basics are in place",
  needs_discovery: "needs a closer look first",
  not_recommended: "not recommended yet",
};

export function deterministicNarrative(f: Facts): Narrative {
  const ready = f.opportunities.filter((o) => o.feasibility === "ready");
  const top = f.opportunities[0];
  const who = f.businessName ?? f.site;
  const tech = f.confirmedTechnologies.slice(0, 5).join(", ");
  const executiveSummary = [
    // The business summary usually starts with the business name already; only prefix it when it doesn't.
    f.businessSummary
      ? f.businessSummary.startsWith(who)
        ? f.businessSummary
        : `${who}: ${f.businessSummary}`
      : `We analysed ${f.pagesAnalysed} public page(s) of ${f.site}.`,
    tech ? `Confirmed technology includes ${tech}.` : "No technology could be confirmed from public signals.",
    f.opportunities.length
      ? `We identified ${f.opportunities.length} evidence-backed AI opportunit${f.opportunities.length === 1 ? "y" : "ies"}; ${ready.length} ${ready.length === 1 ? "is" : "are"} ready to start now. The best place to start is "${top!.title}" (${FEAS_LABEL[top!.feasibility ?? ""] ?? "unscored"}).`
      : f.businessUnderstanding === "not_available"
        ? "AI opportunity analysis did not run, so this report covers technology and capability findings only."
        : "No AI opportunity met our evidence threshold. That is a valid outcome: we only recommend what the evidence supports.",
    f.openQuestions.length ? `${f.openQuestions.length} open question(s) would sharpen these recommendations.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    executiveSummary,
    keyMessage: top
      ? `Start with "${top.title}" - ${FEAS_LABEL[top.feasibility ?? ""] ?? "see details"}.`
      : "Review the findings and answer the open questions to unlock recommendations.",
    nextSteps: [
      ...(top ? [`Check what "${top.title}" needs before starting.`] : []),
      ...(f.openQuestions.length ? ["Ask the client the open questions below (data, systems, volumes)."] : []),
      "Confirm the client's systems and data, so 'likely' findings become confirmed.",
    ].slice(0, 5),
  };
}

/** Returns numbers in `text` that do not appear anywhere in `source` (guards against invented figures). */
export function unknownNumbers(text: string, source: string): string[] {
  const nums = text.match(/\b\d+(?:[.,]\d+)?%?/g) ?? [];
  return [...new Set(nums.filter((n) => !source.includes(n.replace(/%$/, ""))))];
}

// ---------------------------------------------------------------------------------------------
// Orchestration (shared by the inline runner and Inngest)
// ---------------------------------------------------------------------------------------------
export async function finaliseAssessment(assessmentId: string, failed?: string) {
  const db = await getDb();
  const runs = await db.select().from(stageRuns).where(eq(stageRuns.assessmentId, assessmentId));
  const st = Object.fromEntries(runs.map((r) => [r.stage, r.status]));
  const status =
    failed || st.discover !== "succeeded"
      ? "failed"
      : st.business === "succeeded" && st.opportunities === "succeeded" && st.report === "succeeded"
        ? "completed"
        : "partial";
  await db
    .update(assessments)
    .set({ status, completedAt: new Date(), error: failed ?? null })
    .where(eq(assessments.id, assessmentId));
}

export const CATEGORY_TITLE = (c: string) => CATEGORY_LABELS[c as TechCategory] ?? c;
