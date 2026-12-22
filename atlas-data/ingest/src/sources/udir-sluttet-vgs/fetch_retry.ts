/**
 * Retry wrapper for a single fetch — pulled out of index.ts so it is
 * testable without a network, matching the parse.ts / index.ts split the
 * other Udir sources here use.
 *
 * Direct copy of `udir-elevundersokelsen-mobbing-vgo/fetch_retry.ts`.
 *
 * ⚠️ RETRIES NETWORK-LEVEL EXCEPTIONS (the `catch` arm — e.g. `TypeError:
 * fetch failed`) AS WELL AS 429/5xx — see `bufdir-barnefattigdom/fetch_retry.ts`'s
 * header comment (urb-agents #1793/#5) for why that distinction mattered in
 * production for this family of sources.
 *
 * This report's row hierarchy (Nasjonalt → Fylke → Enhet) IS geography, so
 * one call per year returns all 15 fylker at once — only ~15 data calls per
 * run (one per discovered school year), plus 2 setup calls. Far fewer than
 * the EUV-family VGO siblings, which need one call per fylke per year
 * because their row hierarchy is Indikator/Spørsmål instead. `index.ts`
 * still paces calls — this API's own Swagger doc says it is "ikke ment for
 * ekstern bruk i dag" (not intended for external use today).
 */

export type FetchFn = typeof fetch;

export function backoffMs(attempt: number): number {
  // 500ms, 1s, 2s … with small jitter — same shape as lib/pxweb.ts.
  const base = 500 * 2 ** attempt;
  return base + Math.floor(Math.random() * 250);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  label: string,
  opts: { attempts?: number; fetchImpl?: FetchFn; onRetry?: (waitMs: number) => void } = {},
): Promise<Response> {
  const attempts = opts.attempts ?? 3;
  const fetchImpl = opts.fetchImpl ?? fetch;
  let lastErr: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetchImpl(url, init);
      if (res.status === 429 || res.status >= 500) {
        const wait = backoffMs(attempt);
        opts.onRetry?.(wait);
        if (attempt < attempts - 1) await sleep(wait);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      const wait = backoffMs(attempt);
      opts.onRetry?.(wait);
      if (attempt < attempts - 1) await sleep(wait);
    }
  }
  throw lastErr ?? new Error(`fetchWithRetry gave up after ${attempts} attempts for ${url}: non-2xx on every attempt`);
}
