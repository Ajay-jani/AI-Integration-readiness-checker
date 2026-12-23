/**
 * Checks the free-tier setup in .env.local and prints a short pass/fail list. Never prints secret values.
 *   npm run check:setup             -> configuration + one test call per AI key + SMTP login test (if set)
 *   npm run check:setup -- --send   -> also sends one test email to NOTIFY_EMAIL
 */
import { z } from "zod";
import { env, envWarnings } from "../src/lib/config/env";
import { getProviderChain } from "../src/lib/llm";

const ok = (m: string) => console.log(`  ✓ ${m}`);
const bad = (m: string) => console.log(`  ✗ ${m}`);
const info = (m: string) => console.log(`  · ${m}`);
let failures = 0;
const fail = (m: string) => {
  failures++;
  bad(m);
};

async function main() {
  console.log("Encircle AI Readiness Checker - setup check\n");
  let e;
  try {
    e = env();
  } catch (err) {
    fail((err as Error).message);
    process.exit(1);
  }

  for (const w of envWarnings()) fail(`setting ${w}`);

  console.log("Admin");
  if (e.SESSION_SECRET && e.SESSION_SECRET.length >= 32) ok("SESSION_SECRET set");
  else fail("SESSION_SECRET missing or shorter than 32 characters");
  if (e.ADMIN_USERNAME && e.ADMIN_PASSWORD) ok(`main admin: ${e.ADMIN_USERNAME} (sign in at /admin/login)`);
  else fail("ADMIN_USERNAME / ADMIN_PASSWORD missing (password needs 12+ characters)");

  console.log(`\nAI models (optional; order for the ideas step, Claude first when it has a key; steps using AI: ${e.AI_STAGES || "none"}; last resort = rule-based analyst)`);
  const chain = getProviderChain();
  if (!chain.length) info("no AI key: the rule-based analyst writes the recommendations");
  if (!e.ANTHROPIC_API_KEY) info("Claude: no key yet, skipped. Add ANTHROPIC_API_KEY to switch it on");
  let working = 0;
  for (const { key, provider } of chain) {
    try {
      const started = Date.now();
      const res = await provider.generateStructured(
        { promptId: "setup_check", promptVersion: "1", system: "You are a health check. Reply with the requested JSON only.", user: 'Return {"ok": true}.', schema: z.object({ ok: z.boolean() }), maxOutputTokens: 2000 },
        AbortSignal.timeout(60_000),
      );
      if (res.data.ok) {
        working++;
        ok(`${key} answered in ${((Date.now() - started) / 1000).toFixed(1)} s`);
      } else bad(`${key} answered but not as expected`);
    } catch (err) {
      // One failing provider is not fatal (the chain moves on), but say clearly what is wrong.
      bad(`${key} failed: ${String((err as Error).message).slice(0, 220)}`);
    }
  }
  if (chain.length && !working) fail("no AI provider answered: scans will still work with the rule-based analyst");
  if (chain.some((c) => c.provider.trainsOnInputs)) info("free tiers may use inputs for training: only public website text is sent; leads and uploaded documents never are");

  console.log("\nEmail (audit to visitors + lead alerts to the team)");
  if (!e.SMTP_HOST) info("email paused (SMTP_HOST empty): leads are saved and shown in /admin; visitors download the PDF from the report");
  else if (!e.SMTP_USER || !e.SMTP_PASS) fail("SMTP_USER / SMTP_PASS empty: add the sending address and its app password");
  else {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({ host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_SECURE === "true", auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined });
    try {
      await transport.verify();
      ok(`SMTP login to ${e.SMTP_HOST}:${e.SMTP_PORT} works`);
      if (!e.NOTIFY_EMAIL) fail("NOTIFY_EMAIL empty: the team will not get lead / walkthrough alerts");
      else if (process.argv.includes("--send")) {
        await transport.sendMail({ from: e.SMTP_FROM, to: e.NOTIFY_EMAIL, subject: "AI Readiness Checker - test email", text: "Email delivery works. New leads and walkthrough requests will arrive at this address." });
        ok(`test email sent to ${e.NOTIFY_EMAIL}`);
      } else info("run with -- --send to send a test email to NOTIFY_EMAIL");
    } catch (err) {
      fail(`SMTP failed: ${String((err as Error).message).slice(0, 200)}`);
    }
    if ((e.SMTP_FROM ?? "").includes("example.com")) fail('SMTP_FROM not set: use your sending address, e.g. "Encircle Technologies <you@gmail.com>"');
  }

  console.log("\nDatabase");
  if (!e.DATABASE_URL) info("embedded local database (.data/) - on Vercel, add the free Neon database (sets DATABASE_URL)");
  else if (e.DATABASE_URL.startsWith("pglite:")) info(`embedded database at ${e.DATABASE_URL.slice(7)}`);
  else ok("Postgres DATABASE_URL set");

  console.log(failures ? `\n${failures} item(s) to fix.` : "\nAll set.");
  process.exit(failures ? 1 : 0);
}

main();
