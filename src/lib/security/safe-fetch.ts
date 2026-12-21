import { Agent, fetch as undiciFetch } from "undici";
import { lookup as dnsLookupCb, type LookupAddress } from "node:dns";
import { BlockedUrlError, isPublicIp, validateOutboundUrl, type Resolver } from "./url-guard";

/**
 * The ONLY way the app fetches untrusted URLs.
 *  - every redirect hop is re-validated (max 5)
 *  - the socket-level DNS lookup rejects non-public IPs, so a host that re-resolves to
 *    127.0.0.1 between our check and the connect (DNS rebinding) is still blocked
 *  - the body is size-capped after decompression (zip-bomb safe), with a hard timeout
 *  - only text-like content types are accepted; nothing fetched is ever executed
 */

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

export function guardedLookup(hostname: string, options: { all?: boolean } | number, callback: LookupCallback) {
  const opts = typeof options === "number" ? { family: options } : options;
  dnsLookupCb(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    const list = addresses as LookupAddress[];
    const bad = list.find((a) => !isPublicIp(a.address));
    if (bad || list.length === 0) {
      const e = new Error(`Blocked connection to non-public address for ${hostname}`) as NodeJS.ErrnoException;
      e.code = "EBLOCKED";
      return callback(e, "");
    }
    if ((opts as { all?: boolean }).all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

const dispatcher = new Agent({
  connect: { lookup: guardedLookup as never, timeout: 10_000 },
  headersTimeout: 15_000,
  bodyTimeout: 15_000,
  maxRedirections: 0,
} as ConstructorParameters<typeof Agent>[0]);

export const TEXT_CONTENT_TYPES = [
  "text/html",
  "application/xhtml+xml",
  "text/plain",
  "text/xml",
  "application/xml",
  "application/json",
  "application/ld+json",
  "application/yaml",
  "application/x-yaml",
  "text/yaml",
  "text/markdown",
];

export interface SafeFetchOptions {
  maxBytes: number;
  timeoutMs: number;
  userAgent: string;
  maxRedirects?: number;
  accept?: string[];
  resolver?: Resolver; // injectable for tests
}

export interface SafeFetchResult {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  setCookieNames: string[];
  contentType: string;
  body: string;
  bytes: number;
  truncated: boolean;
  redirects: string[];
  fetchedAt: string;
}

export class FetchRejectedError extends Error {
  constructor(
    message: string,
    public readonly code: "content_type" | "too_many_redirects" | "timeout" | "network" | "blocked",
  ) {
    super(message);
    this.name = "FetchRejectedError";
  }
}

export async function safeFetch(input: URL, opts: SafeFetchOptions): Promise<SafeFetchResult> {
  const maxRedirects = opts.maxRedirects ?? 5;
  const accept = opts.accept ?? TEXT_CONTENT_TYPES;
  const redirects: string[] = [];
  let current = input;
  const signal = AbortSignal.timeout(opts.timeoutMs);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await validateOutboundUrl(current, opts.resolver);
    let res: Awaited<ReturnType<typeof undiciFetch>>;
    try {
      res = await undiciFetch(current, {
        dispatcher,
        redirect: "manual",
        signal,
        headers: {
          "user-agent": opts.userAgent,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
          "accept-language": "en;q=0.9,*;q=0.5",
        },
      });
    } catch (err) {
      throw mapNetworkError(err);
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      const next = new URL(res.headers.get("location")!, current);
      next.hash = "";
      redirects.push(next.toString());
      current = next;
      continue;
    }

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const mime = contentType.split(";")[0].trim();
    if (mime && !accept.includes(mime)) {
      await res.body?.cancel();
      throw new FetchRejectedError(`Unsupported content type: ${mime}`, "content_type");
    }

    const { text, bytes, truncated } = await readCapped(res, opts.maxBytes, contentType);
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      if (k !== "set-cookie") headers[k] = v.slice(0, 1000);
    });
    // Keep cookie NAMES only (useful tech signals); never store values.
    const setCookieNames = res.headers
      .getSetCookie()
      .map((c) => c.split("=")[0].trim())
      .filter(Boolean)
      .slice(0, 50);

    return {
      requestedUrl: input.toString(),
      finalUrl: current.toString(),
      status: res.status,
      headers,
      setCookieNames,
      contentType: mime,
      body: text,
      bytes,
      truncated,
      redirects,
      fetchedAt: new Date().toISOString(),
    };
  }
  throw new FetchRejectedError("Too many redirects.", "too_many_redirects");
}

async function readCapped(
  res: Awaited<ReturnType<typeof undiciFetch>>,
  maxBytes: number,
  contentType: string,
): Promise<{ text: string; bytes: number; truncated: boolean }> {
  if (!res.body) return { text: "", bytes: 0, truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let truncated = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (bytes + value.byteLength > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - bytes));
      bytes = maxBytes;
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
    bytes += value.byteLength;
  }
  const buf = Buffer.concat(chunks);
  const charset = /charset=([^;]+)/i.exec(contentType)?.[1]?.trim().replace(/"/g, "") ?? "utf-8";
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    decoder = new TextDecoder("utf-8");
  }
  return { text: decoder.decode(buf), bytes, truncated };
}

function mapNetworkError(err: unknown): Error {
  if (err instanceof BlockedUrlError) return err;
  const e = err as { name?: string; code?: string; cause?: { code?: string; message?: string } };
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return new FetchRejectedError("The site took too long to respond.", "timeout");
  if (e?.cause?.code === "EBLOCKED") return new FetchRejectedError("Connection blocked: the host resolved to a non-public address.", "blocked");
  return new FetchRejectedError(`Network error: ${e?.cause?.code ?? e?.code ?? "unknown"}`, "network");
}
