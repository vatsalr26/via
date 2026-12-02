import { z } from 'zod';
import { AppError } from './errors';
import { log } from './log';

export interface FetchOptions<T> {
  schema: z.ZodType<T>;
  /** Per attempt. */
  timeoutMs?: number;
  /** Extra attempts after the first, only for timeouts, network errors and 5xx. */
  retries?: number;
  /** Name used in logs. */
  name: string;
  signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * fetch + timeout + one retry + Zod validation. Never logs URLs with keys in them
 * (keys go in headers, and the logger redacts them anyway).
 */
export async function fetchJson<T>(url: string, init: RequestInit, opts: FetchOptions<T>): Promise<T> {
  const { schema, timeoutMs = 10_000, retries = 1, name } = opts;
  let lastError: AppError | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    const signals = [AbortSignal.timeout(timeoutMs), ...(opts.signal ? [opts.signal] : [])];
    try {
      const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.any(signals) });
      const ms = Date.now() - started;
      if (res.status === 401 || res.status === 403) {
        log('error', 'upstream.rejected', { name, status: res.status, ms });
        // Digitransit answers 403 both for a bad key and when rate limiting kicks in.
        throw new AppError('UPSTREAM_REJECTED_KEY', `${name} refused the request (HTTP ${res.status}).`);
      }
      if (res.status === 429) throw new AppError('UPSTREAM_RATE_LIMITED', `${name} is rate limiting us.`);
      if (res.status >= 500) {
        lastError = new AppError('UPSTREAM_ERROR', `${name} returned HTTP ${res.status}.`);
        log('warn', 'upstream.5xx', { name, status: res.status, ms, attempt });
        if (attempt < retries) { await sleep(300); continue; }
        throw lastError;
      }
      if (!res.ok) throw new AppError('UPSTREAM_ERROR', `${name} returned HTTP ${res.status}.`);
      const json: unknown = await res.json();
      const parsed = schema.safeParse(json);
      if (!parsed.success) {
        log('error', 'upstream.invalid', { name, issues: parsed.error.issues.slice(0, 5).map(i => ({ path: i.path.join('.'), message: i.message })) });
        throw new AppError('INVALID_UPSTREAM_DATA', `${name} sent data in an unexpected shape.`);
      }
      log('debug', 'upstream.ok', { name, ms, attempt });
      return parsed.data;
    } catch (e) {
      if (e instanceof AppError) throw e;
      if (opts.signal?.aborted) throw new AppError('UPSTREAM_TIMEOUT', 'Request was cancelled.');
      const timedOut = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError');
      lastError = new AppError(timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR', timedOut ? `${name} did not answer in time.` : `Could not reach ${name}.`);
      log('warn', timedOut ? 'upstream.timeout' : 'upstream.network', { name, attempt, error: e });
      if (attempt < retries) { await sleep(300); continue; }
      throw lastError;
    }
  }
  throw lastError ?? new AppError('INTERNAL', 'Unreachable');
}
