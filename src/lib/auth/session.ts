/**
 * Admin session cookie: base64url(JSON payload) + "." + HMAC-SHA256 signature. Uses Web Crypto only, so the same
 * code verifies sessions in proxy.ts and in server components/actions. Stateless; expires after SESSION_TTL_S.
 */
export const ADMIN_COOKIE = "air_admin";
export const SESSION_TTL_S = 7 * 24 * 3600;

export interface AdminSession {
  sub: string; // admin id
  username: string;
  exp: number; // unix seconds
}

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) => Buffer.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).toString("base64url");

async function key(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(s: AdminSession, secret: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(s)));
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(token: string | undefined, secret: string, now = Date.now()): Promise<AdminSession | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await key(secret), Buffer.from(sig, "base64url"), enc.encode(payload));
  } catch {
    return null;
  }
  if (!ok) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AdminSession;
    if (typeof s.exp !== "number" || s.exp * 1000 < now || typeof s.sub !== "string") return null;
    return s;
  } catch {
    return null;
  }
}

/** Dev fallback so local development works without configuring a secret; production requires SESSION_SECRET (env.ts). */
export function sessionSecret(): string {
  return process.env.SESSION_SECRET || "dev-only-insecure-session-secret-change-me";
}
