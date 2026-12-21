import "server-only";
import { env } from "@/lib/config/env";
import { escapeHtml } from "@/lib/report/audit-html";

/** Nodemailer over any SMTP server (plan §3). Not configured => "skipped", recorded and visible in the admin panel. */
export type SendResult = { status: "sent" } | { status: "skipped"; reason: string } | { status: "failed"; reason: string };

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

export function emailConfigured(): boolean {
  return Boolean(env().SMTP_HOST);
}

export async function sendMail(mail: Mail): Promise<SendResult> {
  const e = env();
  if (!e.SMTP_HOST) return { status: "skipped", reason: "Email is not configured (SMTP_HOST is empty)." };
  try {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_SECURE === "true",
      auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
    });
    await transport.sendMail({ from: e.SMTP_FROM, ...mail });
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", reason: (err as Error).message.slice(0, 300) };
  }
}

/** Small, safe HTML email wrapper. Every dynamic value must already be escaped by the caller (use `esc`). */
export function emailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><body style="margin:0;background:#fbf9f4;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#141414">
<div style="max-width:560px;margin:0 auto;padding:28px 22px">
<div style="font-weight:800;font-size:18px;letter-spacing:-.02em">Encircle <span style="color:#d49600">Technologies</span></div>
<div style="background:#fff;border:1px solid #e6dfcf;border-radius:14px;padding:22px;margin-top:16px">
<h1 style="font-size:20px;margin:0 0 10px;letter-spacing:-.02em">${title}</h1>
${bodyHtml}
</div>
<p style="font-size:12px;color:#6b7079;margin-top:14px">You received this because you requested an AI Integration Readiness scan on the Encircle website and agreed to be contacted.</p>
</div></body></html>`;
}

export const esc = escapeHtml;
