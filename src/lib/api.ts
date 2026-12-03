'use client';
import type { ApiError } from '@/domain/types';

export class ApiFailure extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Calls VIA's own API. 15 s timeout (or `timeoutMs`), one retry for network errors and 5xx (never for 4xx),
 * and cancellation through `signal` so stale requests never overwrite newer results.
 */
export async function api<T>(path: string, init: RequestInit & { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 15_000, ...rest } = init;
  init = rest;
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const signals = [AbortSignal.timeout(timeoutMs), ...(init.signal ? [init.signal] : [])];
    try {
      const res = await fetch(path, { ...init, signal: AbortSignal.any(signals), headers: { 'content-type': 'application/json', ...init.headers } });
      const body = await res.json().catch(() => null) as T | ApiError | null;
      if (res.ok && body) return body as T;
      const err = (body as ApiError | null)?.error;
      const failure = new ApiFailure(err?.code ?? 'UPSTREAM_ERROR', err?.message ?? `HTTP ${res.status}`, res.status);
      // 504: the server already waited for its upstream; asking again would only double the wait.
      if (res.status < 500 || res.status === 504 || attempt === 1) throw failure;
      last = failure;
    } catch (e) {
      if (init.signal?.aborted) throw e;
      if (e instanceof ApiFailure && (e.status < 500 || e.status === 504 || attempt === 1)) throw e;
      if (!(e instanceof ApiFailure)) {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        last = new ApiFailure(offline ? 'OFFLINE' : e instanceof DOMException && e.name === 'TimeoutError' ? 'UPSTREAM_TIMEOUT' : 'NETWORK', 'Request failed', 0);
        if (offline || attempt === 1) throw last;
      }
    }
    await sleep(400);
  }
  throw last;
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
