import ipaddr from "ipaddr.js";
import { lookup as dnsLookup } from "node:dns/promises";

/**
 * SSRF protection. Every outbound URL is checked here, and the safe-fetch dispatcher
 * re-checks the IP actually being connected to (defeats DNS rebinding).
 */

export class BlockedUrlError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "invalid_url"
      | "protocol"
      | "credentials"
      | "port"
      | "hostname"
      | "private_ip"
      | "dns_failure",
  ) {
    super(message);
    this.name = "BlockedUrlError";
  }
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_PORTS = new Set(["", "80", "443"]);
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home.arpa", ".corp"];
const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata", "instance-data"]);

/** Only globally routable unicast addresses are allowed. */
export function isPublicIp(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  let ip = ipaddr.parse(address);
  // Unwrap IPv4-mapped IPv6 (::ffff:10.0.0.1) so it is judged as IPv4.
  if (ip.kind() === "ipv6" && (ip as ipaddr.IPv6).isIPv4MappedAddress()) {
    ip = (ip as ipaddr.IPv6).toIPv4Address();
  }
  const range = ip.range();
  if (range !== "unicast") return false; // private, loopback, linkLocal, uniqueLocal, carrierGradeNat, reserved, multicast...
  if (ip.kind() === "ipv4") {
    const [a, b, c] = (ip as ipaddr.IPv4).octets;
    // Extra IPv4 ranges ipaddr.js reports as unicast but that are not public.
    if (a === 0) return false;
    // 192.0.0.0/24 IETF + 192.0.2.0/24 TEST-NET-1 only: the rest of 192.0.x.x is public (WordPress.com / WordPress VIP hosting)
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  } else {
    const parts = (ip as ipaddr.IPv6).parts;
    if (parts[0] === 0x2001 && parts[1] === 0x0db8) return false; // documentation
    if (parts[0] === 0x0064 && parts[1] === 0xff9b) return false; // NAT64 can reach internal IPv4
  }
  return true;
}

export interface ValidatedUrl {
  url: URL;
  addresses: string[];
}

/** Normalises user input like "example.com" to https://example.com/ and checks the syntax-level rules. */
export function parseTargetUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) throw new BlockedUrlError("Enter just the main address of your website, for example yourstore.com.", "invalid_url");
  // A frequent slip: an email address, which a URL parser would read as "user name @ website"
  if (/^[^\s@/:]+@[^\s@/:]+$/.test(trimmed)) throw new BlockedUrlError("That looks like an email address. Enter your website address, for example yourstore.com.", "credentials");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new BlockedUrlError("That does not look like a website address. Try something like yourstore.com.", "invalid_url");
  }
  assertUrlShape(url);
  url.hash = "";
  return url;
}

export function assertUrlShape(url: URL): void {
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new BlockedUrlError("We can only scan websites. Enter an address like yourstore.com.", "protocol");
  }
  if (url.username || url.password) {
    throw new BlockedUrlError("Please remove the user name and password from the address.", "credentials");
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    throw new BlockedUrlError(`Please remove ":${url.port}" from the address and try again.`, "port");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new BlockedUrlError("This address only works on a private network. Enter a website that anyone can open.", "hostname");
  }
  const bare = host.startsWith("[") ? host.slice(1, -1) : host;
  if (ipaddr.isValid(bare)) {
    if (!isPublicIp(bare)) throw new BlockedUrlError("This address only works on a private network. Enter a website that anyone can open.", "private_ip");
  } else if (!host.includes(".")) {
    throw new BlockedUrlError(`Please add the ending of the address, for example ${host}.com.`, "hostname");
  } else if (/^\d+$/.test(host.split(".").pop() ?? "")) {
    // Numeric TLD => some odd IP notation (e.g. 0x7f.1) - refuse rather than guess.
    throw new BlockedUrlError("That does not look like a website address. Try something like yourstore.com.", "hostname");
  }
}

export type Resolver = (hostname: string) => Promise<string[]>;

const defaultResolver: Resolver = async (hostname) => {
  const records = await dnsLookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
};

/** The system's own lookup can wait far longer than a visitor will. */
const DNS_TIMEOUT_MS = 8_000;

/** Full check: shape + DNS. Every resolved address must be public (one bad record = reject). */
export async function validateOutboundUrl(url: URL, resolve: Resolver = defaultResolver): Promise<ValidatedUrl> {
  assertUrlShape(url);
  const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
  if (ipaddr.isValid(host)) return { url, addresses: [host] };
  let addresses: string[];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    addresses = await Promise.race([resolve(host), new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("DNS timeout")), DNS_TIMEOUT_MS)))]);
  } catch {
    throw new BlockedUrlError(`We could not find ${host}. Check the spelling and try again.`, "dns_failure");
  } finally {
    clearTimeout(timer);
  }
  if (addresses.length === 0) throw new BlockedUrlError(`We could not find ${host}. Check the spelling and try again.`, "dns_failure");
  const bad = addresses.find((a) => !isPublicIp(a));
  if (bad) throw new BlockedUrlError(`${host} only works on a private network. Enter a website that anyone can open.`, "private_ip");
  return { url, addresses };
}
