import { PolicyBlockedError, QuotaExceededError, TransientProviderError, type LlmProvider } from "./types";

/**
 * Runs one AI step on several models that back each other up.
 *  - Models start in order. When one is slow, the next starts beside it instead of waiting for it to time out.
 *  - The first answer from a strong model wins and the others are cancelled.
 *  - An answer from a lighter model is kept while a strong one is still working; if no strong answer comes, the caller
 *    gets the lighter answers (up to `enough`) and combines them in code.
 *  - A busy strong model is asked again with a smaller request.
 *  - Models without quota or with a bad key are skipped for a while. No answer at all = the rule-based analyst (code).
 */
export interface ChainEntry {
  key: string; // e.g. "gemini:gemini-4-hydrogen"
  provider: LlmProvider;
  /** Its answer is good enough to end the step at once. */
  strong?: boolean;
  /** Start the next model beside this one after this long (default: `hedgeMs` of the step). */
  hedgeMs?: number;
}

export interface Attempt {
  /** Send a smaller request: this model was too busy for the normal one. */
  compact: boolean;
  /** Aborted when another model has answered or the step is out of time. */
  signal: AbortSignal;
}

const MIN = 60_000;
const SHORT_WAIT_MS = 30_000;
type Cooldowns = Map<string, number>;
const store = globalThis as unknown as { __llmCooldowns?: Cooldowns };
export const cooldowns = (): Cooldowns => (store.__llmCooldowns ??= new Map());

/** How long to skip a provider after this error (0 = don't skip). */
export function cooldownFor(err: unknown): number {
  const msg = String((err as Error)?.message ?? err);
  // Out of quota: until the provider says it resets, checked again every 6 hours at the latest.
  if (err instanceof QuotaExceededError) return Math.min(err.retryAfterMs ?? 60 * MIN, 360 * MIN);
  if (err instanceof TransientProviderError) return /\b429\b|rate|quota/i.test(msg) ? Math.min(Math.max(err.retryAfterMs ?? 0, MIN), 5 * MIN) : MIN;
  if (err instanceof PolicyBlockedError) return 0;
  if ((err as Error)?.name === "TimeoutError" || /timed? ?out|timeout|aborted/i.test(msg)) return 3 * MIN; // the next step of this scan must not wait for it again
  if (/\b(401|403)\b|api key|unauthori[sz]ed|permission|forbidden/i.test(msg)) return 30 * MIN; // wrong/missing key
  if (/\b404\b|no endpoints|not found/i.test(msg)) return 10 * MIN; // model gone / privacy setting blocks free models
  return 0; // invalid output: use another model now, keep this one available
}

export interface ChainAnswer<R> {
  value: R;
  entry: ChainEntry;
}
/** `answers` holds one strong answer, or one or more lighter ones in the order they arrived. */
export type ChainResult<R> = { ok: true; answers: ChainAnswer<R>[]; notes: string[] } | { ok: false; notes: string[] };

export interface ChainOptions {
  /** Time this step may use in total. */
  budgetMs?: number;
  /** Do not start a model with less time than this left. */
  minWindowMs?: number;
  hedgeMs?: number;
  /** How many lighter answers to collect when no strong model answers. */
  enough?: number;
  /** How long to keep waiting for a strong model once enough lighter answers are in. */
  graceMs?: number;
  /** How long to wait for anything better once the first lighter answer is in. */
  settleMs?: number;
  maxParallel?: number;
  /** Waits before asking a busy strong model again, with a smaller request. */
  retryBusyMs?: number[];
  cd?: Cooldowns;
}

export async function runChain<R>(entries: ChainEntry[], fn: (p: LlmProvider, attempt: Attempt) => Promise<R>, opts: ChainOptions = {}): Promise<ChainResult<R>> {
  const { budgetMs = 240_000, minWindowMs = 12_000, hedgeMs = 20_000, enough = 1, graceMs = 25_000, settleMs = 45_000, maxParallel = 3, retryBusyMs = [8_000, 15_000] } = opts;
  const cd = opts.cd ?? cooldowns();
  const end = Date.now() + budgetMs;
  const notes: string[] = [];
  const answers: ChainAnswer<R>[] = [];
  const stop = new AbortController();
  const queue = [...entries];
  const running = new Map<Promise<void>, ChainEntry>();
  const retries: { entry: ChainEntry; at: number; compact: boolean }[] = [];
  const tries = new Map<string, number>();
  let hedgeAt = 0; // when the next model may start although others are still working
  let graceEnd = Infinity;
  let winner: ChainAnswer<R> | undefined;

  const start = (entry: ChainEntry, compact: boolean) => {
    const p: Promise<void> = (async () => {
      try {
        const answer = { value: await fn(entry.provider, { compact, signal: stop.signal }), entry };
        if (entry.strong) winner ??= answer;
        else {
          answers.push(answer);
          graceEnd = Math.min(graceEnd, Date.now() + (answers.length >= enough ? graceMs : settleMs));
        }
      } catch (err) {
        if (stop.signal.aborted) return; // cancelled by us: says nothing about this model
        notes.push(`${entry.key} failed: ${String((err as Error)?.message ?? err).replace(/\s+/g, " ").slice(0, 140)}`);
        const busy = err instanceof TransientProviderError && !/\b429\b|rate|quota/i.test(err.message);
        const n = tries.get(entry.key) ?? 0;
        if (busy && entry.strong && n < retryBusyMs.length) {
          tries.set(entry.key, n + 1);
          retries.push({ entry, at: Date.now() + retryBusyMs[n], compact: true });
          return;
        }
        // "Try again in 18 seconds" (e.g. Groq's per-minute limit): worth one more try.
        if (err instanceof TransientProviderError && n === 0 && err.retryAfterMs && err.retryAfterMs <= SHORT_WAIT_MS) {
          tries.set(entry.key, 1);
          retries.push({ entry, at: Date.now() + err.retryAfterMs + 1_000, compact: false });
          return;
        }
        const wait = cooldownFor(err);
        if (wait) cd.set(entry.key, Date.now() + wait);
      }
    })().finally(() => running.delete(p));
    running.set(p, entry);
    hedgeAt = Date.now() + (entry.hedgeMs ?? hedgeMs);
  };

  while (!winner) {
    const now = Date.now();
    if (now >= end || now >= graceEnd) break;
    const canStart = end - now >= minWindowMs;
    const satisfied = answers.length >= enough;
    // Busy strong models first: a retry does not hold up the others.
    const due = retries.findIndex((r) => r.at <= now);
    if (due >= 0 && canStart) {
      const [r] = retries.splice(due, 1);
      start(r.entry, r.compact);
      continue;
    }
    if (!satisfied && queue.length && canStart && running.size < maxParallel && (running.size === 0 || now >= hedgeAt || (answers.length + running.size < enough && lightTurn(running, queue[0])))) {
      const entry = queue.shift()!;
      if ((cd.get(entry.key) ?? 0) > now) notes.push(`${entry.key} skipped (cooling down after a limit/error)`);
      else start(entry, false);
      continue;
    }
    const strongPending = [...running.values()].some((e) => e.strong) || (canStart && retries.some((r) => r.entry.strong));
    if (satisfied) {
      if (!strongPending) break;
    } else if (!running.size && !(canStart && (retries.length || queue.length))) break;
    // Sleep until something can change: a model finishes, a retry is due, the next model may start, or time is up.
    const wakeAt = Math.min(end, graceEnd, ...(canStart ? retries.map((r) => r.at) : []), !satisfied && queue.length && canStart && running.size < maxParallel ? hedgeAt : end);
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([...running.keys(), new Promise<void>((r) => (timer = setTimeout(r, Math.max(1, wakeAt - now))))]);
    clearTimeout(timer);
  }

  if (!winner && !answers.length && queue.length) notes.push("not enough time left in this run for another AI provider");
  stop.abort();
  // Let the cancelled calls write their log lines, but never wait long for them.
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.allSettled(running.keys()), new Promise((r) => (timer = setTimeout(r, 1_500)))]);
  clearTimeout(timer);
  if (winner) return { ok: true, answers: [winner], notes };
  return answers.length ? { ok: true, answers, notes } : { ok: false, notes };
}

/** Two lighter answers are combined, so two lighter models of different companies start together. */
function lightTurn(running: Map<Promise<void>, ChainEntry>, next: ChainEntry): boolean {
  return !next.strong && [...running.values()].every((e) => !e.strong && e.provider.id !== next.provider.id);
}
