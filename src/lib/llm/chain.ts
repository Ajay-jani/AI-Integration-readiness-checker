import { PolicyBlockedError, QuotaExceededError, TransientProviderError, type LlmProvider } from "./types";

/**
 * Free-tier provider chain (Gemini → Gemini Lite → OpenRouter free → Groq → …). The caller runs the stage on the first
 * provider that works; providers that just ran out of quota or are misconfigured are skipped for a while, so later
 * scans don't wait on them. When every provider fails, the caller uses the rule-based analyst (code, no AI).
 */
export interface ChainEntry {
  key: string; // e.g. "gemini:gemini-flash-latest"
  provider: LlmProvider;
  /** One of the strongest models: worth asking again before settling for a weaker one. */
  strong?: boolean;
}

const MIN = 60_000;
type Cooldowns = Map<string, number>;
const store = globalThis as unknown as { __llmCooldowns?: Cooldowns };
export const cooldowns = (): Cooldowns => (store.__llmCooldowns ??= new Map());

/** How long to skip a provider after this error (0 = don't skip, just try the next one now). */
export function cooldownFor(err: unknown): number {
  const msg = String((err as Error)?.message ?? err);
  if (err instanceof QuotaExceededError) return 60 * MIN; // daily/monthly free quota used up
  if (err instanceof TransientProviderError) return /\b429\b|rate|quota/i.test(msg) ? 2 * MIN : 1 * MIN;
  if (err instanceof PolicyBlockedError) return 0;
  if (/\b(401|403)\b|api key|unauthori[sz]ed|permission|forbidden/i.test(msg)) return 30 * MIN; // wrong/missing key
  if (/\b404\b|no endpoints|not found/i.test(msg)) return 10 * MIN; // model gone / privacy setting blocks free models
  return 0; // invalid output, timeout: try the next provider, keep this one available
}

export type ChainResult<R> = { ok: true; value: R; entry: ChainEntry; notes: string[] } | { ok: false; notes: string[] };

export async function runChain<R>(
  entries: ChainEntry[],
  fn: (p: LlmProvider) => Promise<R>,
  opts: { timeLeftMs?: () => number; minWindowMs?: number; now?: () => number; cd?: Cooldowns; retry?: { whileLeftMs: number; waitMs?: number; rounds?: number }; sleep?: (ms: number) => Promise<void> } = {},
): Promise<ChainResult<R>> {
  const now = opts.now ?? Date.now;
  const cd = opts.cd ?? cooldowns();
  const notes: string[] = [];
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  // "Too busy" passes quickly and a weaker model gives a weaker report, so the busy strong models are asked again first.
  const queue = [...entries];
  const busy: ChainEntry[] = [];
  let round = 0;
  while (queue.length || busy.length) {
    const nextIsWeaker = !queue.length || !queue[0].strong;
    if (nextIsWeaker && busy.length) {
      const again = busy.splice(0);
      const r = opts.retry;
      if (r && round < (r.rounds ?? 2) && (opts.timeLeftMs?.() ?? Infinity) > r.whileLeftMs) {
        round++;
        await sleep(r.waitMs ?? 15_000);
        queue.unshift(...again);
      }
      continue;
    }
    const entry = queue.shift()!;
    const until = cd.get(entry.key) ?? 0;
    if (until > now()) {
      notes.push(`${entry.key} skipped (cooling down after a limit/error)`);
      continue;
    }
    if (opts.timeLeftMs && opts.timeLeftMs() < (opts.minWindowMs ?? 45_000)) {
      notes.push("not enough time left in this run for another AI provider");
      break;
    }
    try {
      return { ok: true, value: await fn(entry.provider), entry, notes };
    } catch (err) {
      const isBusy = Boolean(opts.retry && entry.strong && err instanceof TransientProviderError && !/\b429\b|rate|quota/i.test(err.message));
      const wait = isBusy ? 0 : cooldownFor(err); // a busy strong model stays available for the next step too
      if (wait) cd.set(entry.key, now() + wait);
      if (isBusy) busy.push(entry);
      notes.push(`${entry.key} failed: ${String((err as Error)?.message ?? err).slice(0, 140)}`);
    }
  }
  return { ok: false, notes };
}
