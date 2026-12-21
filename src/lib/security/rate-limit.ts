import { createHash } from "node:crypto";

/**
 * Per-visitor scan limit (plan §3: default 5 scans per hour per visitor, so bots cannot run up costs or hammer
 * target sites). We store only a salted SHA-256 of the IP, never the IP itself.
 */
export function clientIp(h: Headers): string {
  // Vercel and most proxies put the original client first in x-forwarded-for.
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || h.get("x-real-ip")?.trim() || "unknown";
}

export function hashIp(ip: string, secret: string): string {
  return createHash("sha256").update(`ip:${secret}:${ip}`).digest("hex").slice(0, 40);
}

export function rateLimitMessage(limit: number): string {
  return `You have reached the limit of ${limit} scans per hour. Please try again a little later.`;
}
