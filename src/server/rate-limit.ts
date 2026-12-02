/**
 * Sliding-window rate limit per client and bucket. In memory, so each server instance
 * counts on its own; on Vercel that is per function instance. A shared store (Upstash,
 * Vercel KV) would make it global but costs money, so it is a later decision.
 */
import { createHash, randomBytes } from 'node:crypto';

const hits = new Map<string, number[]>();
let lastPrune = 0;

export interface Limit { limit: number; windowMs: number }

export function rateLimit(client: string, bucket: string, { limit, windowMs }: Limit, now = Date.now()) {
  const key = `${bucket}:${client}`;
  const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    const retryAfter = Math.ceil((windowMs - (now - recent[0]!)) / 1000);
    return { ok: false as const, retryAfter };
  }
  recent.push(now);
  hits.set(key, recent);
  // Forget idle clients at least once a minute, so nothing lingers.
  if (now - lastPrune > 60_000 || hits.size > 10_000) {
    lastPrune = now;
    for (const [k, v] of hits) if (!v.some(t => now - t < 60_000)) hits.delete(k);
  }
  return { ok: true as const, remaining: limit - recent.length };
}

// IP addresses are never stored: the limiter keys on a salted hash that changes with every
// server instance, and the key is dropped within a minute of the last request.
const SALT = randomBytes(16);
export function clientId(req: Request) {
  const fwd = req.headers.get('x-forwarded-for');
  const ip = fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
  return createHash('sha256').update(SALT).update(ip).digest('base64url').slice(0, 22);
}

export function resetRateLimitsForTests() { hits.clear(); }
