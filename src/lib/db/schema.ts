import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Domain model - see docs/DOMAIN_MODEL.md.
 * Rule of thumb: raw evidence is immutable; every conclusion (finding, opportunity, score)
 * points back to evidence rows so the report is fully traceable.
 */

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const workspaces = pgTable("workspaces", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const ASSESSMENT_STATUS = ["queued", "running", "completed", "partial", "failed"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUS)[number];

export const assessments = pgTable(
  "assessments",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id),
    title: text("title"),
    targetUrl: text("target_url").notNull(),
    host: text("host").notNull(),
    status: text("status", { enum: ASSESSMENT_STATUS }).notNull().default("queued"),
    /** Crawl limits, provider, etc. frozen at creation so re-runs are reproducible. */
    config: jsonb("config").$type<AssessmentConfig>().notNull(),
    /** Versions of prompts / rubric / rules used - recorded for reproducibility. */
    versions: jsonb("versions").$type<Record<string, string>>().notNull().default({}),
    /** Optional business context from the user (who they are, goals). Treated as user-provided evidence. */
    context: text("context"),
    /** Public tool inputs (both optional): visitor-chosen business type and main objective. */
    businessType: text("business_type"),
    objective: text("objective"),
    /** "public" = visitor scan from the website tool; "admin" = internal scan by the Encircle team. */
    origin: text("origin", { enum: ["public", "admin"] }).notNull().default("admin"),
    /** Salted SHA-256 of the requester IP, only for the per-visitor rate limit. The raw IP is never stored. */
    ipHash: text("ip_hash"),
    /** Integration Readiness Score (0–100) computed by rules in src/lib/scoring/readiness.ts. */
    readinessScore: integer("readiness_score"),
    readiness: jsonb("readiness").$type<Record<string, unknown>>(),
    parentId: text("parent_id"),
    error: text("error"),
    createdAt: createdAt(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** Set while the scan is in the admin trash: hidden from the list, nothing deleted, can be restored. */
    trashedAt: timestamp("trashed_at", { withTimezone: true }),
  },
  (t) => [index("assessments_workspace_idx").on(t.workspaceId, t.createdAt), index("assessments_ip_idx").on(t.ipHash, t.createdAt)],
);

export interface AssessmentConfig {
  maxPages: number;
  llmProvider: string;
  llmModel: string;
  respectRobots: true;
}

export const STAGES = ["discover", "detect", "business", "opportunities", "score", "report"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_STATUS = ["pending", "running", "succeeded", "failed", "skipped"] as const;
export type StageStatus = (typeof STAGE_STATUS)[number];

export const stageRuns = pgTable(
  "stage_runs",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    stage: text("stage", { enum: STAGES }).notNull(),
    status: text("status", { enum: STAGE_STATUS }).notNull().default("pending"),
    attempt: integer("attempt").notNull().default(0),
    message: text("message"),
    stats: jsonb("stats").$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("stage_runs_unique").on(t.assessmentId, t.stage)],
);

export const sources = pgTable("sources", {
  id: id(),
  assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["website", "document"] }).notNull(),
  label: text("label").notNull(),
  /** Confidential sources are never sent to LLM providers that may train on inputs. */
  confidential: boolean("confidential").notNull().default(false),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const pages = pgTable(
  "pages",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    sourceId: text("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    finalUrl: text("final_url").notNull(),
    httpStatus: integer("http_status").notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    truncated: boolean("truncated").notNull().default(false),
    title: text("title"),
    pageType: text("page_type").notNull().default("other"),
    contentHash: text("content_hash").notNull(),
    /** Structured extraction (headings, forms, JSON-LD, links, scripts). */
    extracted: jsonb("extracted").$type<Record<string, unknown>>().notNull().default({}),
    /** Visible main text, capped. */
    text: text("text").notNull().default(""),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("pages_unique_url").on(t.assessmentId, t.finalUrl)],
);

export const EVIDENCE_KINDS = [
  "http_header",
  "cookie",
  "script_src",
  "meta_tag",
  "html_marker",
  "text_excerpt",
  "form",
  "structured_data",
  "link",
  "robots",
  "sitemap",
  "document_excerpt",
  "user_context",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const evidence = pgTable(
  "evidence",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    /** Short human/LLM citation handle, unique per assessment: E1, E2, ... */
    ref: text("ref").notNull(),
    sourceId: text("source_id").references(() => sources.id, { onDelete: "cascade" }),
    pageId: text("page_id").references(() => pages.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: EVIDENCE_KINDS }).notNull(),
    /** Where it was found: URL + header name / selector / line. */
    location: text("location").notNull(),
    excerpt: text("excerpt").notNull(),
    confidential: boolean("confidential").notNull().default(false),
    /** For detection hits: which rule/pattern matched (lets the detect stage re-aggregate without re-fetching). */
    signal: jsonb("signal").$type<{ ruleId: string; patternKey: string; patternType: string; strength: string; externalHost?: string }>(),
    hash: text("hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("evidence_ref_unique").on(t.assessmentId, t.ref),
    uniqueIndex("evidence_hash_unique").on(t.assessmentId, t.hash),
  ],
);

export const CERTAINTY = ["confirmed", "inferred", "possible", "unknown", "needs_confirmation"] as const;
export type Certainty = (typeof CERTAINTY)[number];

export const findings = pgTable(
  "findings",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["technology", "capability", "business"] }).notNull(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    category: text("category").notNull(),
    certainty: text("certainty", { enum: CERTAINTY }).notNull(),
    confidence: doublePrecision("confidence").notNull(),
    /** "rule:<id>@<version>" or "llm:<prompt>@<version>" */
    method: text("method").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    limitations: text("limitations"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("findings_unique_key").on(t.assessmentId, t.type, t.key)],
);

export const findingEvidence = pgTable(
  "finding_evidence",
  {
    findingId: text("finding_id").notNull().references(() => findings.id, { onDelete: "cascade" }),
    evidenceId: text("evidence_id").notNull().references(() => evidence.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.findingId, t.evidenceId] })],
);

export const businessProfiles = pgTable("business_profiles", {
  assessmentId: text("assessment_id").primaryKey().references(() => assessments.id, { onDelete: "cascade" }),
  sufficiency: text("sufficiency", { enum: ["sufficient", "partial", "insufficient"] }).notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  grounding: jsonb("grounding").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const FEASIBILITY = ["ready", "with_prerequisites", "needs_discovery", "not_recommended"] as const;
export type Feasibility = (typeof FEASIBILITY)[number];

export const opportunities = pgTable(
  "opportunities",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    categoryId: text("category_id").notNull(),
    title: text("title").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    /** Per-criterion breakdown: rating, points, rule, inputs. */
    scores: jsonb("scores").$type<Record<string, unknown>>().notNull().default({}),
    priorityScore: doublePrecision("priority_score"),
    feasibility: text("feasibility", { enum: FEASIBILITY }),
    feasibilityReasons: jsonb("feasibility_reasons").$type<string[]>().notNull().default([]),
    rank: integer("rank"),
    evidenceRefs: jsonb("evidence_refs").$type<string[]>().notNull().default([]),
    grounding: jsonb("grounding").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("opportunities_assessment_idx").on(t.assessmentId, t.rank)],
);

export const questions = pgTable("questions", {
  id: id(),
  assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  stage: text("stage").notNull(),
  question: text("question").notNull(),
  why: text("why").notNull(),
  answer: text("answer"),
  createdAt: createdAt(),
});

export const reports = pgTable("reports", {
  id: id(),
  assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  /** Narrative only. Facts are always read live from the tables above. */
  narrative: jsonb("narrative").$type<Record<string, unknown>>().notNull(),
  versions: jsonb("versions").$type<Record<string, string>>().notNull().default({}),
  createdAt: createdAt(),
});

export const llmCalls = pgTable(
  "llm_calls",
  {
    id: id(),
    assessmentId: text("assessment_id").references(() => assessments.id, { onDelete: "cascade" }),
    stage: text("stage").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptId: text("prompt_id").notNull(),
    promptVersion: text("prompt_version").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    latencyMs: integer("latency_ms").notNull(),
    status: text("status", { enum: ["ok", "invalid_output", "error", "policy_blocked"] }).notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("llm_calls_assessment_idx").on(t.assessmentId)],
);

/** Visitor lead captured after a public scan (name, email, explicit consent). One lead per scan. */
export const EMAIL_STATUS = ["pending", "sent", "failed", "skipped"] as const;
export const leads = pgTable(
  "leads",
  {
    id: id(),
    assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    consent: boolean("consent").notNull(),
    /** The exact consent wording the visitor agreed to, kept as proof of consent. */
    consentText: text("consent_text").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    emailStatus: text("email_status", { enum: EMAIL_STATUS }).notNull().default("pending"),
    emailError: text("email_error"),
    walkthroughRequestedAt: timestamp("walkthrough_requested_at", { withTimezone: true }),
    walkthroughNotifyStatus: text("walkthrough_notify_status", { enum: EMAIL_STATUS }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("leads_assessment_unique").on(t.assessmentId), index("leads_created_idx").on(t.createdAt)],
);

/** Encircle team accounts for the admin panel. Passwords are scrypt hashes (src/lib/auth/password.ts). */
export const admins = pgTable("admins", {
  id: id(),
  /** Sign-in name; may also be an email address. The column keeps its first name, so live data needs no migration. */
  username: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});
