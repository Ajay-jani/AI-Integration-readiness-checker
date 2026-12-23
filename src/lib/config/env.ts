import { z } from "zod";

/**
 * Central, validated configuration. Every env var the app reads is declared here.
 * Server-only: never import this from a client component.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // ---- Database ----
  // Empty => embedded PGlite (local dev/tests). Production: a Postgres URL (Supabase, or the Docker Compose "db" service).
  // "pglite:<dir>" explicitly selects embedded PGlite (single-box / local production testing only).
  DATABASE_URL: z.string().optional(),
  // Apply pending SQL migrations automatically on first connection (Postgres). PGlite always migrates.
  DB_AUTO_MIGRATE: z.enum(["true", "false"]).default("true"),
  PGLITE_DATA_DIR: z.string().default(".data/pglite"),

  // ---- Pipeline runner ----
  // inline  = run stages in the same serverless function right after the request (default; works on Vercel Hobby -
  //           the no-AI pipeline finishes in seconds to ~1 minute, well inside Hobby's 300 s limit)
  // inngest = optional durable steps via Inngest (only needed for very large crawls or slow AI providers)
  PIPELINE_RUNNER: z.enum(["inline", "inngest"]).default("inline"),

  // ---- LLM providers (all optional - with none configured the built-in local analyst is used) ----
  // auto = every provider that has a key; a name = only that provider; none = no AI
  LLM_PROVIDER: z.enum(["auto", "anthropic", "openrouter", "gemini", "groq", "none"]).default("auto"),
  /** auto = the work is divided per step (getProviderChain in src/lib/llm); or a fixed order, e.g. "gemini,groq". Last resort = rule-based analyst. */
  LLM_CHAIN: z.string().default("auto"),
  /** Pipeline steps that may use AI. Default: only the recommendations; business understanding and report text are code. */
  AI_STAGES: z.string().default("business,opportunities"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  /** More Gemini models, each with its own free daily quota on the same key. "lite" models read the business, the others back up the ideas. */
  GEMINI_FALLBACK_MODELS: z.string().default("gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-helium,gemini-3.5-flash-lite,gemini-3.1-flash-lite"),
  OPENROUTER_API_KEY: z.string().optional(),
  // Verify the exact model slug on openrouter.ai/models before deploying.
  OPENROUTER_MODEL: z.string().default("auto"), // auto = current free models; or a model id
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-4-hydrogen"),
  // "free" tier: Google may use prompts to improve its products. Confidential sources are blocked.
  GEMINI_TIER: z.enum(["free", "paid"]).default("free"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-6"),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000), // per free AI call (Claude gets longer)

  // ---- Crawl limits (defaults sized for free-tier function limits) ----
  CRAWL_MAX_PAGES: z.coerce.number().int().min(1).max(200).default(50),
  CRAWL_MAX_BYTES: z.coerce.number().int().positive().default(3_000_000),
  CRAWL_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  CRAWL_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(3),
  CRAWL_USER_AGENT: z
    .string()
    .default("EncircleReadinessBot/0.1 (+https://encircletechnologies.com; AI readiness assessment)"),

  // ---- Optional headless browser (Playwright/Chromium). Used for JS-built sites and for the audit PDF. ----
  // auto = use it when Chromium is installed (Docker image), silently fall back when it is not (e.g. Vercel Hobby).
  BROWSER: z.enum(["auto", "off"]).default("auto"),
  // Optional: use an installed browser instead of Playwright's bundled Chromium (e.g. "chrome" for local dev).
  BROWSER_CHANNEL: z.string().optional(),

  // ---- Public tool protection ----
  SCANS_PER_HOUR_PER_VISITOR: z.coerce.number().int().positive().default(5),
  // Global daily cap across all visitors (protects target sites and any AI quota).
  DAILY_ASSESSMENT_LIMIT: z.coerce.number().int().positive().default(200),

  // ---- Admin panel ----
  // Signs admin session cookies and salts visitor IP hashes. Required in production (32+ random chars).
  SESSION_SECRET: z.string().min(32).optional(),
  // The main admin: signing in with these creates or updates the account (src/lib/auth/account.ts).
  ADMIN_USERNAME: z.string().trim().min(3).max(200).optional(),
  ADMIN_PASSWORD: z.string().min(12).optional(),

  // ---- Email (Nodemailer over any SMTP server). Unset => emails are skipped and shown as "not sent" in admin. ----
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(), // default: "Encircle Technologies <SMTP_USER>"
  // Encircle team inbox for new leads and walkthrough requests.
  NOTIFY_EMAIL: z.string().email().optional(),
  // Public base URL of this app, used for links in emails (e.g. https://ai-check.encircletechnologies.com).
  APP_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;
let configWarnings: string[] = [];

/** Settings that were present but invalid, and therefore ignored (e.g. "ADMIN_PASSWORD ignored: Too small…"). */
export function envWarnings(): string[] {
  env();
  return configWarnings;
}

export function env(): Env {
  if (cached) return cached;
  // Blank lines in an env file (KEY=) mean "not set", so defaults and optional checks apply.
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  let parsed = EnvSchema.safeParse(raw);
  // One bad setting must not take the whole site down: an invalid value is ignored (its default / "not set" applies)
  // and reported by envWarnings(), check:setup and the admin sign-in page. Values are never logged.
  const warnings: string[] = [];
  for (let i = 0; i < 3 && !parsed.success; i++) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && key in raw) {
        warnings.push(`${key} ignored: ${issue.message}`);
        delete raw[key];
      }
    }
    parsed = EnvSchema.safeParse(raw);
  }
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${issues}`);
  }
  if (warnings.length) console.warn(`[config] ${warnings.join("; ")}`);
  configWarnings = warnings;
  const e = parsed.data;
  if (e.NODE_ENV === "production") {
    if (!e.DATABASE_URL) throw new Error("DATABASE_URL is required in production (Postgres URL, or pglite:<dir> for a single box).");
    if (!e.SESSION_SECRET) throw new Error("SESSION_SECRET (32+ random characters) is required in production.");
  }
  // Free Gmail-style setup: one mailbox sends the audits and receives the team alerts unless told otherwise.
  // Relay services (Brevo etc.) log in with a generated address that is not a mailbox, so it is never used as sender/inbox.
  const relayLogin = /@smtp-brevo\.com$|@smtp\.|^apikey$/i.test(e.SMTP_USER ?? "");
  const smtpUserIsEmail = !relayLogin && z.email().safeParse(e.SMTP_USER).success;
  if (!e.SMTP_FROM) e.SMTP_FROM = smtpUserIsEmail ? `Encircle Technologies <${e.SMTP_USER}>` : "Encircle Technologies <no-reply@example.com>";
  if (!e.NOTIFY_EMAIL && smtpUserIsEmail) e.NOTIFY_EMAIL = e.SMTP_USER;
  cached = e;
  return e;
}

/** Test helper: reset cached env after mutating process.env. */
export function resetEnvCache() {
  cached = undefined;
}
